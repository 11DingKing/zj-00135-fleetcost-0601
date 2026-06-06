const TransportOrder = require("../models/TransportOrder");
const TripCost = require("../models/TripCost");
const Vehicle = require("../models/Vehicle");
const Driver = require("../models/Driver");
const CostPrice = require("../models/CostPrice");
const { Op, fn, col, literal } = require("sequelize");
const moment = require("moment");
const {
  getValidMileage,
  MIN_VALID_MILEAGE,
} = require("../utils/costCalculator");

function parseRouteSegments(routeStr) {
  if (!routeStr) return [];
  const segments = routeStr
    .split(/[,，;；]/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  return segments;
}

function isMultiRoute(routeStr) {
  const segments = parseRouteSegments(routeStr);
  return segments.length > 1;
}

function calculateRouteAllocation(order, routeSegment) {
  const routeStr = order.route;
  const segments = parseRouteSegments(routeStr);

  if (segments.length <= 1) {
    return {
      mileageRatio: 1,
      costRatio: 1,
      isPrimary: routeStr === routeSegment,
    };
  }

  const segmentMileages = segments.map(() => 1 / segments.length);

  const segmentIndex = segments.indexOf(routeSegment);
  if (segmentIndex === -1) {
    return { mileageRatio: 0, costRatio: 0, isPrimary: false };
  }

  return {
    mileageRatio: segmentMileages[segmentIndex],
    costRatio: segmentMileages[segmentIndex],
    isPrimary: segmentIndex === 0,
  };
}

async function getOrdersByMonth(month) {
  const where = {};
  if (month) {
    where.departDate = {
      [Op.gte]: `${month}-01`,
      [Op.lte]: `${month}-31`,
    };
  }
  where.status = { [Op.ne]: "cancelled" };

  return await TransportOrder.findAll({
    where,
    include: [
      { model: Vehicle, as: "vehicle" },
      { model: Driver, as: "driver" },
      { model: TripCost, as: "tripCost" },
    ],
  });
}

function aggregateCosts(orders) {
  const result = {
    totalOrders: orders.length,
    totalMileage: 0,
    validMileage: 0,
    totalFreight: 0,
    totalCost: 0,
    totalProfit: 0,
    totalFuelCost: 0,
    totalDriverSalary: 0,
    totalTollCost: 0,
    totalDepreciationCost: 0,
    totalInsuranceCost: 0,
    lossCount: 0,
    totalEstimatedCost: 0,
    totalEstimatedProfit: 0,
    totalProfitDeviation: 0,
    ordersWithEstimate: 0,
    belowBreakEvenCount: 0,
    zeroMileageCount: 0,
  };

  orders.forEach((order) => {
    const tc = order.tripCost;
    if (!tc) return;

    const ml = parseFloat(order.mileage);
    const validMl = getValidMileage(ml);

    result.totalMileage += ml;
    result.validMileage += validMl;
    result.totalFreight += parseFloat(order.freight);
    result.totalCost += parseFloat(tc.totalCost);
    result.totalProfit += parseFloat(tc.grossProfit);
    result.totalFuelCost += parseFloat(tc.fuelCost);
    result.totalDriverSalary += parseFloat(tc.driverSalary);
    result.totalTollCost += parseFloat(tc.tollCost);
    result.totalDepreciationCost += parseFloat(tc.depreciationCost);
    result.totalInsuranceCost += parseFloat(tc.insuranceCost);

    if (validMl === 0) result.zeroMileageCount++;
    if (tc.isLoss) result.lossCount++;

    if (tc.estimatedTotalCost && tc.estimatedTotalCost > 0) {
      result.ordersWithEstimate++;
      result.totalEstimatedCost += parseFloat(tc.estimatedTotalCost);
      result.totalEstimatedProfit += parseFloat(tc.estimatedGrossProfit);
      result.totalProfitDeviation += parseFloat(tc.profitDeviation || 0);
    }

    if (tc.isBelowBreakEven) result.belowBreakEvenCount++;
  });

  result.avgCostPerKm =
    result.validMileage > 0 ? result.totalCost / result.validMileage : 0;
  result.avgProfitRate =
    result.totalFreight > 0
      ? (result.totalProfit / result.totalFreight) * 100
      : 0;

  result.costStructure = {
    fuelCost:
      result.totalCost > 0
        ? (result.totalFuelCost / result.totalCost) * 100
        : 0,
    driverSalary:
      result.totalCost > 0
        ? (result.totalDriverSalary / result.totalCost) * 100
        : 0,
    tollCost:
      result.totalCost > 0
        ? (result.totalTollCost / result.totalCost) * 100
        : 0,
    depreciationCost:
      result.totalCost > 0
        ? (result.totalDepreciationCost / result.totalCost) * 100
        : 0,
    insuranceCost:
      result.totalCost > 0
        ? (result.totalInsuranceCost / result.totalCost) * 100
        : 0,
  };

  if (result.ordersWithEstimate > 0) {
    result.avgProfitDeviation =
      Math.round(
        (result.totalProfitDeviation / result.ordersWithEstimate) * 100,
      ) / 100;
    result.avgEstimatedProfit =
      Math.round(
        (result.totalEstimatedProfit / result.ordersWithEstimate) * 100,
      ) / 100;
    result.avgActualProfit =
      result.ordersWithEstimate > 0
        ? Math.round((result.totalProfit / result.ordersWithEstimate) * 100) /
          100
        : 0;
    result.avgProfitDeviationRate =
      result.totalEstimatedProfit !== 0
        ? Math.round(
            (result.totalProfitDeviation /
              Math.abs(result.totalEstimatedProfit)) *
              10000,
          ) / 100
        : 0;
    result.profitDeviationAnalysis = getDeviationAnalysis(
      result.totalProfitDeviation,
      result.avgProfitDeviationRate,
    );
  }

  return result;
}

function getDeviationAnalysis(totalDeviation, deviationRate) {
  if (totalDeviation > 0) {
    return {
      direction: "超预期盈利",
      description: `实际毛利比预估高出 ${Math.abs(totalDeviation).toFixed(2)} 元，偏差率 ${Math.abs(deviationRate).toFixed(2)}%`,
      level:
        deviationRate > 20
          ? "大幅超预期"
          : deviationRate > 10
            ? "小幅超预期"
            : "符合预期",
    };
  } else if (totalDeviation < 0) {
    return {
      direction: "低于预期",
      description: `实际毛利比预估少了 ${Math.abs(totalDeviation).toFixed(2)} 元，偏差率 ${Math.abs(deviationRate).toFixed(2)}%`,
      level:
        deviationRate < -20
          ? "大幅低于预期"
          : deviationRate < -10
            ? "小幅低于预期"
            : "符合预期",
    };
  }
  return {
    direction: "完全符合",
    description: "实际毛利与预估完全一致",
    level: "符合预期",
  };
}

function getOrderDeviationList(orders) {
  return orders
    .filter((o) => o.tripCost && o.tripCost.estimatedTotalCost > 0)
    .map((o) => ({
      id: o.id,
      orderNo: o.orderNo,
      route: o.route,
      plateNumber: o.vehicle ? o.vehicle.plateNumber : "",
      driverName: o.driver ? o.driver.name : "",
      freight: parseFloat(o.freight),
      estimatedCost: parseFloat(o.tripCost.estimatedTotalCost),
      estimatedProfit: parseFloat(o.tripCost.estimatedGrossProfit),
      actualCost: parseFloat(o.tripCost.totalCost),
      actualProfit: parseFloat(o.tripCost.grossProfit),
      profitDeviation: parseFloat(o.tripCost.profitDeviation || 0),
      profitDeviationRate: parseFloat(o.tripCost.profitDeviationRate || 0),
      breakEvenFreight: parseFloat(o.tripCost.breakEvenFreight),
      suggestedFreight: parseFloat(o.tripCost.suggestedFreight),
      isBelowBreakEven: o.tripCost.isBelowBreakEven,
    }))
    .sort((a, b) => Math.abs(b.profitDeviation) - Math.abs(a.profitDeviation));
}

exports.getMonthlySummary = async (req, res) => {
  try {
    const { month } = req.query;
    const reportMonth = month || moment().format("YYYY-MM");

    const orders = await getOrdersByMonth(reportMonth);
    const summary = aggregateCosts(orders);

    const prevMonth = moment(reportMonth)
      .subtract(1, "month")
      .format("YYYY-MM");
    const prevOrders = await getOrdersByMonth(prevMonth);
    const prevSummary = aggregateCosts(prevOrders);

    const fuelPrices = await CostPrice.findAll({
      where: { month: { [Op.in]: [prevMonth, reportMonth] } },
      order: [["month", "ASC"]],
    });

    let fuelPriceMom = 0;
    if (fuelPrices.length >= 2) {
      const prevPrice = parseFloat(fuelPrices[0].fuelPrice);
      const currPrice = parseFloat(fuelPrices[1].fuelPrice);
      fuelPriceMom =
        prevPrice > 0 ? ((currPrice - prevPrice) / prevPrice) * 100 : 0;
    }

    const costItemsRanking = [
      {
        name: "燃油费",
        value: summary.totalFuelCost,
        ratio: summary.costStructure.fuelCost,
      },
      {
        name: "司机工资",
        value: summary.totalDriverSalary,
        ratio: summary.costStructure.driverSalary,
      },
      {
        name: "过路费",
        value: summary.totalTollCost,
        ratio: summary.costStructure.tollCost,
      },
      {
        name: "车辆折旧",
        value: summary.totalDepreciationCost,
        ratio: summary.costStructure.depreciationCost,
      },
      {
        name: "保险摊销",
        value: summary.totalInsuranceCost,
        ratio: summary.costStructure.insuranceCost,
      },
    ].sort((a, b) => b.value - a.value);

    const deviationList = getOrderDeviationList(orders);

    res.json({
      code: 200,
      message: "success",
      data: {
        month: reportMonth,
        ...summary,
        costItemsRanking,
        fuelPriceMom: Math.round(fuelPriceMom * 100) / 100,
        prevMonthComparison: {
          totalOrdersChange:
            prevSummary.totalOrders > 0
              ? (
                  ((summary.totalOrders - prevSummary.totalOrders) /
                    prevSummary.totalOrders) *
                  100
                ).toFixed(2) + "%"
              : "-",
          totalProfitChange:
            prevSummary.totalProfit > 0
              ? (
                  ((summary.totalProfit - prevSummary.totalProfit) /
                    prevSummary.totalProfit) *
                  100
                ).toFixed(2) + "%"
              : "-",
          costPerKmChange:
            prevSummary.avgCostPerKm > 0
              ? (
                  ((summary.avgCostPerKm - prevSummary.avgCostPerKm) /
                    prevSummary.avgCostPerKm) *
                  100
                ).toFixed(2) + "%"
              : "-",
        },
        profitDeviation:
          summary.ordersWithEstimate > 0
            ? {
                totalEstimatedProfit:
                  Math.round(summary.totalEstimatedProfit * 100) / 100,
                totalActualProfit: Math.round(summary.totalProfit * 100) / 100,
                totalProfitDeviation:
                  Math.round(summary.totalProfitDeviation * 100) / 100,
                avgProfitDeviation: summary.avgProfitDeviation,
                avgProfitDeviationRate: summary.avgProfitDeviationRate,
                analysis: summary.profitDeviationAnalysis,
                ordersWithEstimate: summary.ordersWithEstimate,
                topDeviationOrders: deviationList.slice(0, 5),
              }
            : null,
      },
    });
  } catch (error) {
    res.status(500).json({
      code: 500,
      message: error.message,
    });
  }
};

exports.getProfitDeviationReport = async (req, res) => {
  try {
    const { month } = req.query;
    const reportMonth = month || moment().format("YYYY-MM");

    const orders = await getOrdersByMonth(reportMonth);
    const summary = aggregateCosts(orders);
    const deviationList = getOrderDeviationList(orders);

    const overEstimated = deviationList.filter((o) => o.profitDeviation > 0);
    const underEstimated = deviationList.filter((o) => o.profitDeviation < 0);
    const onTarget = deviationList.filter((o) => o.profitDeviation === 0);

    const deviationSummary = {
      totalOrders: deviationList.length,
      overEstimatedCount: overEstimated.length,
      underEstimatedCount: underEstimated.length,
      onTargetCount: onTarget.length,
      avgOverDeviation:
        overEstimated.length > 0
          ? Math.round(
              (overEstimated.reduce((sum, o) => sum + o.profitDeviation, 0) /
                overEstimated.length) *
                100,
            ) / 100
          : 0,
      avgUnderDeviation:
        underEstimated.length > 0
          ? Math.round(
              (underEstimated.reduce((sum, o) => sum + o.profitDeviation, 0) /
                underEstimated.length) *
                100,
            ) / 100
          : 0,
      maxOverDeviation:
        overEstimated.length > 0
          ? Math.max(...overEstimated.map((o) => o.profitDeviation))
          : 0,
      maxUnderDeviation:
        underEstimated.length > 0
          ? Math.min(...underEstimated.map((o) => o.profitDeviation))
          : 0,
    };

    res.json({
      code: 200,
      message: "success",
      data: {
        month: reportMonth,
        overview:
          summary.ordersWithEstimate > 0
            ? {
                totalEstimatedProfit:
                  Math.round(summary.totalEstimatedProfit * 100) / 100,
                totalActualProfit: Math.round(summary.totalProfit * 100) / 100,
                totalProfitDeviation:
                  Math.round(summary.totalProfitDeviation * 100) / 100,
                avgProfitDeviation: summary.avgProfitDeviation,
                avgProfitDeviationRate: summary.avgProfitDeviationRate,
                analysis: summary.profitDeviationAnalysis,
              }
            : null,
        deviationSummary,
        deviationList,
        overEstimatedList: overEstimated,
        underEstimatedList: underEstimated,
        belowBreakEvenList: deviationList.filter((o) => o.isBelowBreakEven),
      },
    });
  } catch (error) {
    res.status(500).json({
      code: 500,
      message: error.message,
    });
  }
};

exports.getVehicleReport = async (req, res) => {
  try {
    const { month } = req.query;

    const orders = await getOrdersByMonth(month);

    const vehicleMap = {};
    orders.forEach((order) => {
      const vid = order.vehicleId;
      if (!vehicleMap[vid]) {
        vehicleMap[vid] = {
          vehicle: order.vehicle,
          orders: [],
          totalMileage: 0,
          validMileage: 0,
          totalFreight: 0,
          totalCost: 0,
          totalProfit: 0,
          totalFuelCost: 0,
          lossCount: 0,
          zeroMileageCount: 0,
        };
      }
      vehicleMap[vid].orders.push(order);
      const tc = order.tripCost;
      if (tc) {
        const ml = parseFloat(order.mileage);
        const validMl = getValidMileage(ml);
        vehicleMap[vid].totalMileage += ml;
        vehicleMap[vid].validMileage += validMl;
        vehicleMap[vid].totalFreight += parseFloat(order.freight);
        vehicleMap[vid].totalCost += parseFloat(tc.totalCost);
        vehicleMap[vid].totalProfit += parseFloat(tc.grossProfit);
        vehicleMap[vid].totalFuelCost += parseFloat(tc.fuelCost);
        if (validMl === 0) vehicleMap[vid].zeroMileageCount++;
        if (tc.isLoss) vehicleMap[vid].lossCount++;
      }
    });

    const vehicleList = Object.values(vehicleMap).map((v) => ({
      vehicleId: v.vehicle.id,
      plateNumber: v.vehicle.plateNumber,
      vehicleType: v.vehicle.vehicleType,
      orderCount: v.orders.length,
      totalMileage: Math.round(v.totalMileage * 100) / 100,
      validMileage: Math.round(v.validMileage * 100) / 100,
      totalFreight: Math.round(v.totalFreight * 100) / 100,
      totalCost: Math.round(v.totalCost * 100) / 100,
      totalProfit: Math.round(v.totalProfit * 100) / 100,
      totalFuelCost: Math.round(v.totalFuelCost * 100) / 100,
      avgCostPerKm:
        v.validMileage > 0
          ? Math.round((v.totalCost / v.validMileage) * 10000) / 10000
          : 0,
      profitRate:
        v.totalFreight > 0
          ? Math.round((v.totalProfit / v.totalFreight) * 10000) / 100
          : 0,
      lossCount: v.lossCount,
      zeroMileageCount: v.zeroMileageCount,
      isLoss: v.totalProfit < 0,
    }));

    vehicleList.sort((a, b) => b.totalProfit - a.totalProfit);

    const profitRanking = [...vehicleList].map((v, i) => ({
      rank: i + 1,
      plateNumber: v.plateNumber,
      vehicleType: v.vehicleType,
      totalProfit: v.totalProfit,
    }));

    const costPerKmRanking = [...vehicleList]
      .filter((v) => v.validMileage > 0)
      .sort((a, b) => a.avgCostPerKm - b.avgCostPerKm)
      .map((v, i) => ({
        rank: i + 1,
        plateNumber: v.plateNumber,
        vehicleType: v.vehicleType,
        avgCostPerKm: v.avgCostPerKm,
      }));

    res.json({
      code: 200,
      message: "success",
      data: {
        month: month || "全部",
        vehicleList,
        profitRanking,
        costPerKmRanking,
      },
    });
  } catch (error) {
    res.status(500).json({
      code: 500,
      message: error.message,
    });
  }
};

exports.getDriverReport = async (req, res) => {
  try {
    const { month } = req.query;

    const orders = await getOrdersByMonth(month);

    const driverMap = {};
    orders.forEach((order) => {
      const did = order.driverId;
      if (!driverMap[did]) {
        driverMap[did] = {
          driver: order.driver,
          orders: [],
          totalMileage: 0,
          validMileage: 0,
          totalFreight: 0,
          totalCost: 0,
          totalProfit: 0,
          totalDriverSalary: 0,
          lossCount: 0,
          zeroMileageCount: 0,
        };
      }
      driverMap[did].orders.push(order);
      const tc = order.tripCost;
      if (tc) {
        const ml = parseFloat(order.mileage);
        const validMl = getValidMileage(ml);
        driverMap[did].totalMileage += ml;
        driverMap[did].validMileage += validMl;
        driverMap[did].totalFreight += parseFloat(order.freight);
        driverMap[did].totalCost += parseFloat(tc.totalCost);
        driverMap[did].totalProfit += parseFloat(tc.grossProfit);
        driverMap[did].totalDriverSalary += parseFloat(tc.driverSalary);
        if (validMl === 0) driverMap[did].zeroMileageCount++;
        if (tc.isLoss) driverMap[did].lossCount++;
      }
    });

    const driverList = Object.values(driverMap).map((d) => ({
      driverId: d.driver.id,
      name: d.driver.name,
      salaryType: d.driver.salaryType,
      orderCount: d.orders.length,
      totalMileage: Math.round(d.totalMileage * 100) / 100,
      validMileage: Math.round(d.validMileage * 100) / 100,
      totalFreight: Math.round(d.totalFreight * 100) / 100,
      totalCost: Math.round(d.totalCost * 100) / 100,
      totalProfit: Math.round(d.totalProfit * 100) / 100,
      totalDriverSalary: Math.round(d.totalDriverSalary * 100) / 100,
      avgCostPerKm:
        d.validMileage > 0
          ? Math.round((d.totalCost / d.validMileage) * 10000) / 10000
          : 0,
      avgProfitPerTrip:
        d.orders.length > 0
          ? Math.round((d.totalProfit / d.orders.length) * 100) / 100
          : 0,
      profitRate:
        d.totalFreight > 0
          ? Math.round((d.totalProfit / d.totalFreight) * 10000) / 100
          : 0,
      lossCount: d.lossCount,
      zeroMileageCount: d.zeroMileageCount,
    }));

    driverList.sort((a, b) => b.totalProfit - a.totalProfit);

    res.json({
      code: 200,
      message: "success",
      data: {
        month: month || "全部",
        driverList,
      },
    });
  } catch (error) {
    res.status(500).json({
      code: 500,
      message: error.message,
    });
  }
};

exports.getRouteReport = async (req, res) => {
  try {
    const { month } = req.query;

    const orders = await getOrdersByMonth(month);

    const routeMap = {};
    const processedOrderIds = new Set();

    function initRouteEntry(routeKey, order) {
      if (!routeMap[routeKey]) {
        const parts = routeKey.split("-");
        routeMap[routeKey] = {
          route: routeKey,
          startPoint: parts[0] || "",
          endPoint: parts[1] || "",
          orders: [],
          totalMileage: 0,
          validMileage: 0,
          totalFreight: 0,
          totalCost: 0,
          totalProfit: 0,
          lossCount: 0,
          zeroMileageCount: 0,
          crossRouteCount: 0,
        };
      }
    }

    orders.forEach((order) => {
      const tc = order.tripCost;
      if (!tc) return;
      if (processedOrderIds.has(order.id)) return;

      const ml = parseFloat(order.mileage);
      const validMl = getValidMileage(ml);
      const freight = parseFloat(order.freight);
      const cost = parseFloat(tc.totalCost);
      const profit = parseFloat(tc.grossProfit);
      const isLoss = tc.isLoss;

      const segments = parseRouteSegments(order.route);

      if (segments.length > 1) {
        const segmentCount = segments.length;
        segments.forEach((seg, idx) => {
          initRouteEntry(seg, order);
          const ratio = 1 / segmentCount;
          const segMl = ml * ratio;
          const segValidMl = validMl * ratio;
          const segFreight = freight * ratio;
          const segCost = cost * ratio;
          const segProfit = profit * ratio;

          routeMap[seg].orders.push(order);
          routeMap[seg].totalMileage += segMl;
          routeMap[seg].validMileage += segValidMl;
          routeMap[seg].totalFreight += segFreight;
          routeMap[seg].totalCost += segCost;
          routeMap[seg].totalProfit += segProfit;
          routeMap[seg].crossRouteCount++;
          if (segValidMl === 0) routeMap[seg].zeroMileageCount++;
          if (isLoss) routeMap[seg].lossCount++;
        });
      } else {
        const routeKey = segments[0] || order.route;
        initRouteEntry(routeKey, order);
        routeMap[routeKey].orders.push(order);
        routeMap[routeKey].totalMileage += ml;
        routeMap[routeKey].validMileage += validMl;
        routeMap[routeKey].totalFreight += freight;
        routeMap[routeKey].totalCost += cost;
        routeMap[routeKey].totalProfit += profit;
        if (validMl === 0) routeMap[routeKey].zeroMileageCount++;
        if (isLoss) routeMap[routeKey].lossCount++;
      }

      processedOrderIds.add(order.id);
    });

    const routeList = Object.values(routeMap).map((r) => ({
      route: r.route,
      startPoint: r.startPoint,
      endPoint: r.endPoint,
      orderCount: r.orders.length,
      crossRouteCount: r.crossRouteCount,
      avgMileage:
        r.orders.length > 0
          ? Math.round((r.totalMileage / r.orders.length) * 100) / 100
          : 0,
      avgFreight:
        r.orders.length > 0
          ? Math.round((r.totalFreight / r.orders.length) * 100) / 100
          : 0,
      avgCost:
        r.orders.length > 0
          ? Math.round((r.totalCost / r.orders.length) * 100) / 100
          : 0,
      totalMileage: Math.round(r.totalMileage * 100) / 100,
      validMileage: Math.round(r.validMileage * 100) / 100,
      totalFreight: Math.round(r.totalFreight * 100) / 100,
      totalCost: Math.round(r.totalCost * 100) / 100,
      totalProfit: Math.round(r.totalProfit * 100) / 100,
      avgCostPerKm:
        r.validMileage > 0
          ? Math.round((r.totalCost / r.validMileage) * 10000) / 10000
          : 0,
      profitRate:
        r.totalFreight > 0
          ? Math.round((r.totalProfit / r.totalFreight) * 10000) / 100
          : 0,
      lossCount: r.lossCount,
      zeroMileageCount: r.zeroMileageCount,
      lossRate:
        r.orders.length > 0
          ? Math.round((r.lossCount / r.orders.length) * 10000) / 100
          : 0,
      isLoss: r.totalProfit < 0,
    }));

    const profitRanking = [...routeList]
      .sort((a, b) => b.totalProfit - a.totalProfit)
      .map((r, i) => ({
        rank: i + 1,
        route: r.route,
        totalProfit: r.totalProfit,
        orderCount: r.orderCount,
      }));

    const lossRoutes = routeList
      .filter((r) => r.isLoss)
      .sort((a, b) => a.totalProfit - b.totalProfit);

    res.json({
      code: 200,
      message: "success",
      data: {
        month: month || "全部",
        routeList,
        profitRanking,
        lossRoutes,
      },
    });
  } catch (error) {
    res.status(500).json({
      code: 500,
      message: error.message,
    });
  }
};

exports.getCostTrend = async (req, res) => {
  try {
    const { months = 6 } = req.query;

    const monthList = [];
    for (let i = parseInt(months) - 1; i >= 0; i--) {
      monthList.push(moment().subtract(i, "month").format("YYYY-MM"));
    }

    const trend = [];
    for (const month of monthList) {
      const orders = await getOrdersByMonth(month);
      const summary = aggregateCosts(orders);

      trend.push({
        month,
        totalOrders: summary.totalOrders,
        totalMileage: Math.round(summary.totalMileage * 100) / 100,
        totalFreight: Math.round(summary.totalFreight * 100) / 100,
        totalCost: Math.round(summary.totalCost * 100) / 100,
        totalProfit: Math.round(summary.totalProfit * 100) / 100,
        avgCostPerKm: Math.round(summary.avgCostPerKm * 10000) / 10000,
        profitRate: Math.round(summary.avgProfitRate * 100) / 100,
        totalFuelCost: Math.round(summary.totalFuelCost * 100) / 100,
      });
    }

    const fuelPrices = await CostPrice.findAll({
      where: { month: { [Op.in]: monthList } },
      order: [["month", "ASC"]],
    });

    const fuelTrend = monthList.map((month) => {
      const cp = fuelPrices.find((f) => f.month === month);
      return {
        month,
        fuelPrice: cp ? parseFloat(cp.fuelPrice) : null,
      };
    });

    for (let i = 1; i < fuelTrend.length; i++) {
      const curr = fuelTrend[i];
      const prev = fuelTrend[i - 1];
      if (curr.fuelPrice && prev.fuelPrice && prev.fuelPrice > 0) {
        curr.momChange =
          Math.round((curr.fuelPrice - prev.fuelPrice) * 100) / 100;
        curr.momRate =
          Math.round(
            ((curr.fuelPrice - prev.fuelPrice) / prev.fuelPrice) * 10000,
          ) / 100;
      }
    }

    res.json({
      code: 200,
      message: "success",
      data: {
        costTrend: trend,
        fuelTrend,
      },
    });
  } catch (error) {
    res.status(500).json({
      code: 500,
      message: error.message,
    });
  }
};

exports.getCostAnalysis = async (req, res) => {
  try {
    const { month } = req.query;

    const orders = await getOrdersByMonth(month);
    const summary = aggregateCosts(orders);

    const costDetails = [
      {
        name: "燃油费",
        value: Math.round(summary.totalFuelCost * 100) / 100,
        ratio: Math.round(summary.costStructure.fuelCost * 100) / 100,
        color: "#FF6B6B",
      },
      {
        name: "司机工资",
        value: Math.round(summary.totalDriverSalary * 100) / 100,
        ratio: Math.round(summary.costStructure.driverSalary * 100) / 100,
        color: "#4ECDC4",
      },
      {
        name: "过路费",
        value: Math.round(summary.totalTollCost * 100) / 100,
        ratio: Math.round(summary.costStructure.tollCost * 100) / 100,
        color: "#45B7D1",
      },
      {
        name: "车辆折旧",
        value: Math.round(summary.totalDepreciationCost * 100) / 100,
        ratio: Math.round(summary.costStructure.depreciationCost * 100) / 100,
        color: "#96CEB4",
      },
      {
        name: "保险摊销",
        value: Math.round(summary.totalInsuranceCost * 100) / 100,
        ratio: Math.round(summary.costStructure.insuranceCost * 100) / 100,
        color: "#FFEAA7",
      },
    ].sort((a, b) => b.value - a.value);

    res.json({
      code: 200,
      message: "success",
      data: {
        month: month || "全部",
        totalCost: Math.round(summary.totalCost * 100) / 100,
        avgCostPerKm: Math.round(summary.avgCostPerKm * 10000) / 10000,
        costDetails,
        topCostItem: costDetails[0],
      },
    });
  } catch (error) {
    res.status(500).json({
      code: 500,
      message: error.message,
    });
  }
};

exports.getDashboard = async (req, res) => {
  try {
    const { month } = req.query;
    const reportMonth = month || moment().format("YYYY-MM");

    const orders = await getOrdersByMonth(reportMonth);
    const summary = aggregateCosts(orders);

    const lossOrders = orders.filter((o) => o.tripCost && o.tripCost.isLoss);

    const runningOrders = await TransportOrder.count({
      where: { status: "running" },
    });

    const totalVehicles = await Vehicle.count({ where: { status: 1 } });
    const totalDrivers = await Driver.count({ where: { status: 1 } });

    const costDetails = [
      { name: "燃油费", value: summary.totalFuelCost },
      { name: "司机工资", value: summary.totalDriverSalary },
      { name: "过路费", value: summary.totalTollCost },
      { name: "车辆折旧", value: summary.totalDepreciationCost },
      { name: "保险摊销", value: summary.totalInsuranceCost },
    ].sort((a, b) => b.value - a.value);

    res.json({
      code: 200,
      message: "success",
      data: {
        month: reportMonth,
        overview: {
          totalOrders: summary.totalOrders,
          runningOrders,
          totalVehicles,
          totalDrivers,
          totalMileage: Math.round(summary.totalMileage * 100) / 100,
          totalFreight: Math.round(summary.totalFreight * 100) / 100,
          totalCost: Math.round(summary.totalCost * 100) / 100,
          totalProfit: Math.round(summary.totalProfit * 100) / 100,
          avgCostPerKm: Math.round(summary.avgCostPerKm * 10000) / 10000,
          profitRate: Math.round(summary.avgProfitRate * 100) / 100,
          lossCount: summary.lossCount,
          lossRate:
            summary.totalOrders > 0
              ? Math.round((summary.lossCount / summary.totalOrders) * 10000) /
                100
              : 0,
        },
        topCostItem: costDetails[0],
        latestLossOrders: lossOrders.slice(0, 5).map((o) => ({
          id: o.id,
          orderNo: o.orderNo,
          route: o.route,
          freight: parseFloat(o.freight),
          totalCost: o.tripCost ? parseFloat(o.tripCost.totalCost) : 0,
          grossProfit: o.tripCost ? parseFloat(o.tripCost.grossProfit) : 0,
          plateNumber: o.vehicle ? o.vehicle.plateNumber : "",
          driverName: o.driver ? o.driver.name : "",
        })),
      },
    });
  } catch (error) {
    res.status(500).json({
      code: 500,
      message: error.message,
    });
  }
};
