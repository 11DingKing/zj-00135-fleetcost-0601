const moment = require("moment");
const CostPrice = require("../models/CostPrice");
const Vehicle = require("../models/Vehicle");
const Driver = require("../models/Driver");

const MIN_VALID_MILEAGE = 1;

function getValidMileage(mileage) {
  const ml = parseFloat(mileage);
  return ml >= MIN_VALID_MILEAGE ? ml : 0;
}

async function getCostPriceByMonth(month) {
  let costPrice = await CostPrice.findOne({ where: { month } });
  if (!costPrice) {
    const latest = await CostPrice.findOne({
      order: [["month", "DESC"]],
    });
    if (!latest) {
      throw new Error("未找到成本单价配置，请先设置当月成本单价");
    }
    costPrice = latest;
  }
  return costPrice;
}

function getMonthFromDate(dateStr) {
  return moment(dateStr).format("YYYY-MM");
}

function calculateCostComponents(
  mileage,
  vehicle,
  driver,
  costPrice,
  departDate,
  arriveDate,
) {
  const ml = parseFloat(mileage);
  const fuelConsumption = parseFloat(vehicle.fuelConsumption);
  const fuelPrice = parseFloat(costPrice.fuelPrice);
  const tollRate = parseFloat(costPrice.tollRate);
  const monthlyInsurance = parseFloat(vehicle.monthlyInsurance);
  const monthlyDepreciation = parseFloat(vehicle.monthlyDepreciation);

  const fuelCost = (ml / 100) * fuelConsumption * fuelPrice;

  let driverSalary = 0;
  if (driver.salaryType === "mileage") {
    driverSalary = ml * parseFloat(driver.salaryRate);
  } else if (driver.salaryType === "trip") {
    driverSalary = parseFloat(driver.salaryRate);
  }

  const tollCost = ml * tollRate;

  const daysInMonth = moment(departDate).daysInMonth();
  const tripDays = arriveDate
    ? Math.max(1, moment(arriveDate).diff(moment(departDate), "days") + 1)
    : 1;

  const depreciationCost = (monthlyDepreciation / daysInMonth) * tripDays;
  const insuranceCost = (monthlyInsurance / daysInMonth) * tripDays;
  const otherCost = 0;

  const totalCost =
    fuelCost +
    driverSalary +
    tollCost +
    depreciationCost +
    insuranceCost +
    otherCost;

  const validMl = getValidMileage(ml);

  return {
    fuelCost: Math.round(fuelCost * 100) / 100,
    driverSalary: Math.round(driverSalary * 100) / 100,
    tollCost: Math.round(tollCost * 100) / 100,
    depreciationCost: Math.round(depreciationCost * 100) / 100,
    insuranceCost: Math.round(insuranceCost * 100) / 100,
    otherCost: 0,
    totalCost: Math.round(totalCost * 100) / 100,
    costPerKm:
      validMl > 0 ? Math.round((totalCost / validMl) * 10000) / 10000 : 0,
    fuelPriceUsed: fuelPrice,
    isValidMileage: validMl > 0,
  };
}

async function estimateTripCost(params) {
  const {
    vehicleId,
    driverId,
    mileage,
    cargoWeight,
    freight,
    departDate,
    arriveDate,
    expectedProfitRate = 15,
  } = params;

  const vehicle = await Vehicle.findByPk(vehicleId);
  if (!vehicle || vehicle.status !== 1) {
    throw new Error("所选车辆不存在或已停用");
  }

  const driver = await Driver.findByPk(driverId);
  if (!driver || driver.status !== 1) {
    throw new Error("所选司机不存在或已离职");
  }

  const month = getMonthFromDate(departDate);
  const costPrice = await getCostPriceByMonth(month);

  const costComponents = calculateCostComponents(
    mileage,
    vehicle,
    driver,
    costPrice,
    departDate,
    arriveDate,
  );

  const estimatedTotalCost = costComponents.totalCost;
  const breakEvenFreight = estimatedTotalCost;
  const suggestedFreight =
    Math.round(estimatedTotalCost * (1 + expectedProfitRate / 100) * 100) / 100;

  const actualFreight = parseFloat(freight) || 0;
  const estimatedGrossProfit =
    actualFreight > 0
      ? Math.round((actualFreight - estimatedTotalCost) * 100) / 100
      : 0;
  const estimatedProfitRate =
    actualFreight > 0
      ? Math.round((estimatedGrossProfit / actualFreight) * 10000) / 100
      : 0;
  const isBelowBreakEven =
    actualFreight > 0 && actualFreight < breakEvenFreight;
  const isEstimatedLoss = actualFreight > 0 && estimatedGrossProfit < 0;

  const warning = isBelowBreakEven
    ? `⚠️ 警告：当前运费 ${actualFreight} 元低于保本运费 ${breakEvenFreight} 元，此单预计亏本 ${Math.abs(estimatedGrossProfit)} 元，慎接！`
    : null;

  return {
    estimated: {
      fuelCost: costComponents.fuelCost,
      driverSalary: costComponents.driverSalary,
      tollCost: costComponents.tollCost,
      depreciationCost: costComponents.depreciationCost,
      insuranceCost: costComponents.insuranceCost,
      otherCost: costComponents.otherCost,
      totalCost: estimatedTotalCost,
      grossProfit: estimatedGrossProfit,
      profitRate: estimatedProfitRate,
      costPerKm: costComponents.costPerKm,
      fuelPriceUsed: costComponents.fuelPriceUsed,
    },
    breakEvenFreight,
    suggestedFreight,
    expectedProfitRate,
    isBelowBreakEven,
    isEstimatedLoss,
    warning,
    costDetail: {
      燃油费: `${costComponents.fuelCost} 元 (${mileage}km × ${vehicle.fuelConsumption}L/100km × ${costComponents.fuelPriceUsed}元/L)`,
      司机工资: `${costComponents.driverSalary} 元 (${driver.salaryType === "mileage" ? mileage + "km × " + driver.salaryRate + "元/km" : driver.salaryRate + "元/趟"})`,
      过路费: `${costComponents.tollCost} 元 (${mileage}km × ${costPrice.tollRate}元/km)`,
      车辆折旧: `${costComponents.depreciationCost} 元`,
      保险摊销: `${costComponents.insuranceCost} 元`,
      合计成本: `${estimatedTotalCost} 元`,
    },
    suggestion: isBelowBreakEven
      ? "建议与货主协商提高运费，或拒绝此单"
      : actualFreight >= suggestedFreight
        ? "运费不错，可以承接"
        : "运费略低，但在可接受范围内",
  };
}

async function calculateTripCost(
  order,
  vehicle,
  driver,
  costPrice,
  estimatedData = null,
) {
  const mileage = parseFloat(order.mileage);
  const freight = parseFloat(order.freight);

  const month = getMonthFromDate(order.departDate);
  const cp = costPrice || (await getCostPriceByMonth(month));

  const costComponents = calculateCostComponents(
    mileage,
    vehicle,
    driver,
    cp,
    order.departDate,
    order.arriveDate,
  );

  const totalCost = costComponents.totalCost;
  const grossProfit = freight - totalCost;
  const profitRate = freight > 0 ? (grossProfit / freight) * 100 : 0;
  const isLoss = grossProfit < 0;

  const result = {
    fuelCost: costComponents.fuelCost,
    driverSalary: costComponents.driverSalary,
    tollCost: costComponents.tollCost,
    depreciationCost: costComponents.depreciationCost,
    insuranceCost: costComponents.insuranceCost,
    otherCost: 0,
    totalCost: costComponents.totalCost,
    grossProfit: Math.round(grossProfit * 100) / 100,
    profitRate: Math.round(profitRate * 100) / 100,
    costPerKm: costComponents.costPerKm,
    isLoss,
    fuelPriceUsed: costComponents.fuelPriceUsed,
    costMonth: month,
  };

  if (estimatedData) {
    result.estimatedFuelCost = estimatedData.estimated.fuelCost;
    result.estimatedDriverSalary = estimatedData.estimated.driverSalary;
    result.estimatedTollCost = estimatedData.estimated.tollCost;
    result.estimatedDepreciationCost = estimatedData.estimated.depreciationCost;
    result.estimatedInsuranceCost = estimatedData.estimated.insuranceCost;
    result.estimatedTotalCost = estimatedData.estimated.totalCost;
    result.estimatedGrossProfit = estimatedData.estimated.grossProfit;
    result.estimatedProfitRate = estimatedData.estimated.profitRate;
    result.breakEvenFreight = estimatedData.breakEvenFreight;
    result.suggestedFreight = estimatedData.suggestedFreight;
    result.isBelowBreakEven = estimatedData.isBelowBreakEven;
    result.estimatedFuelPrice = estimatedData.estimated.fuelPriceUsed;

    const profitDeviation = result.grossProfit - result.estimatedGrossProfit;
    const profitDeviationRate =
      result.estimatedGrossProfit !== 0
        ? Math.round(
            (profitDeviation / Math.abs(result.estimatedGrossProfit)) * 10000,
          ) / 100
        : 0;

    result.profitDeviation = Math.round(profitDeviation * 100) / 100;
    result.profitDeviationRate = profitDeviationRate;
  }

  return result;
}

async function recalculateOrdersByCriteria({
  month,
  vehicleId = null,
  includeCompleted = true,
  costPriceOverrides = null,
}) {
  const TransportOrder = require("../models/TransportOrder");
  const TripCost = require("../models/TripCost");
  const { Op } = require("sequelize");

  const statusCondition = includeCompleted
    ? { [Op.in]: ["running", "completed"] }
    : { [Op.eq]: "running" };

  const whereClause = {
    status: statusCondition,
    departDate: {
      [Op.gte]: `${month}-01`,
      [Op.lte]: `${month}-31`,
    },
  };

  if (vehicleId !== null) {
    whereClause.vehicleId = vehicleId;
  }

  const orders = await TransportOrder.findAll({
    where: whereClause,
    include: [
      { model: Vehicle, as: "vehicle" },
      { model: Driver, as: "driver" },
    ],
  });

  const results = [];
  for (const order of orders) {
    let costPrice = await getCostPriceByMonth(
      getMonthFromDate(order.departDate),
    );

    if (costPriceOverrides) {
      costPrice = { ...costPrice.toJSON(), ...costPriceOverrides };
    }

    let existingEstimate = null;
    const existingTripCost = await TripCost.findOne({
      where: { orderId: order.id },
    });
    if (existingTripCost && existingTripCost.estimatedTotalCost > 0) {
      existingEstimate = {
        estimated: {
          fuelCost: existingTripCost.estimatedFuelCost,
          driverSalary: existingTripCost.estimatedDriverSalary,
          tollCost: existingTripCost.estimatedTollCost,
          depreciationCost: existingTripCost.estimatedDepreciationCost,
          insuranceCost: existingTripCost.estimatedInsuranceCost,
          totalCost: existingTripCost.estimatedTotalCost,
          grossProfit: existingTripCost.estimatedGrossProfit,
          profitRate: existingTripCost.estimatedProfitRate,
          fuelPriceUsed: existingTripCost.estimatedFuelPrice,
        },
        breakEvenFreight: existingTripCost.breakEvenFreight,
        suggestedFreight: existingTripCost.suggestedFreight,
        isBelowBreakEven: existingTripCost.isBelowBreakEven,
      };
    }

    const costData = await calculateTripCost(
      order,
      order.vehicle,
      order.driver,
      costPrice,
      existingEstimate,
    );

    let tripCost = existingTripCost;
    if (tripCost) {
      await tripCost.update(costData);
    } else {
      costData.orderId = order.id;
      tripCost = await TripCost.create(costData);
    }

    results.push({
      orderId: order.id,
      orderNo: order.orderNo,
      status: order.status,
      ...costData,
    });
  }

  return results;
}

async function recalculateAllRunningOrders(newFuelPrice, month) {
  return await recalculateOrdersByCriteria({
    month,
    includeCompleted: false,
    costPriceOverrides: { fuelPrice: newFuelPrice },
  });
}

module.exports = {
  calculateTripCost,
  estimateTripCost,
  calculateCostComponents,
  getCostPriceByMonth,
  getMonthFromDate,
  recalculateAllRunningOrders,
  recalculateOrdersByCriteria,
  getValidMileage,
  MIN_VALID_MILEAGE,
};
