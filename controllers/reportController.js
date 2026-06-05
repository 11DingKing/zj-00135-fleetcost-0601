const TransportOrder = require('../models/TransportOrder');
const TripCost = require('../models/TripCost');
const Vehicle = require('../models/Vehicle');
const Driver = require('../models/Driver');
const CostPrice = require('../models/CostPrice');
const { Op, fn, col, literal } = require('sequelize');
const moment = require('moment');

async function getOrdersByMonth(month) {
  const where = {};
  if (month) {
    where.departDate = {
      [Op.gte]: `${month}-01`,
      [Op.lte]: `${month}-31`
    };
  }
  where.status = { [Op.ne]: 'cancelled' };
  
  return await TransportOrder.findAll({
    where,
    include: [
      { model: Vehicle, as: 'vehicle' },
      { model: Driver, as: 'driver' },
      { model: TripCost, as: 'tripCost' }
    ]
  });
}

function aggregateCosts(orders) {
  const result = {
    totalOrders: orders.length,
    totalMileage: 0,
    totalFreight: 0,
    totalCost: 0,
    totalProfit: 0,
    totalFuelCost: 0,
    totalDriverSalary: 0,
    totalTollCost: 0,
    totalDepreciationCost: 0,
    totalInsuranceCost: 0,
    lossCount: 0
  };
  
  orders.forEach(order => {
    const tc = order.tripCost;
    if (!tc) return;
    
    result.totalMileage += parseFloat(order.mileage);
    result.totalFreight += parseFloat(order.freight);
    result.totalCost += parseFloat(tc.totalCost);
    result.totalProfit += parseFloat(tc.grossProfit);
    result.totalFuelCost += parseFloat(tc.fuelCost);
    result.totalDriverSalary += parseFloat(tc.driverSalary);
    result.totalTollCost += parseFloat(tc.tollCost);
    result.totalDepreciationCost += parseFloat(tc.depreciationCost);
    result.totalInsuranceCost += parseFloat(tc.insuranceCost);
    
    if (tc.isLoss) result.lossCount++;
  });
  
  result.avgCostPerKm = result.totalMileage > 0 ? result.totalCost / result.totalMileage : 0;
  result.avgProfitRate = result.totalFreight > 0 ? (result.totalProfit / result.totalFreight) * 100 : 0;
  
  result.costStructure = {
    fuelCost: result.totalCost > 0 ? (result.totalFuelCost / result.totalCost * 100) : 0,
    driverSalary: result.totalCost > 0 ? (result.totalDriverSalary / result.totalCost * 100) : 0,
    tollCost: result.totalCost > 0 ? (result.totalTollCost / result.totalCost * 100) : 0,
    depreciationCost: result.totalCost > 0 ? (result.totalDepreciationCost / result.totalCost * 100) : 0,
    insuranceCost: result.totalCost > 0 ? (result.totalInsuranceCost / result.totalCost * 100) : 0
  };
  
  return result;
}

exports.getMonthlySummary = async (req, res) => {
  try {
    const { month } = req.query;
    const reportMonth = month || moment().format('YYYY-MM');
    
    const orders = await getOrdersByMonth(reportMonth);
    const summary = aggregateCosts(orders);
    
    const prevMonth = moment(reportMonth).subtract(1, 'month').format('YYYY-MM');
    const prevOrders = await getOrdersByMonth(prevMonth);
    const prevSummary = aggregateCosts(prevOrders);
    
    const fuelPrices = await CostPrice.findAll({
      where: { month: { [Op.in]: [prevMonth, reportMonth] } },
      order: [['month', 'ASC']]
    });
    
    let fuelPriceMom = 0;
    if (fuelPrices.length >= 2) {
      const prevPrice = parseFloat(fuelPrices[0].fuelPrice);
      const currPrice = parseFloat(fuelPrices[1].fuelPrice);
      fuelPriceMom = prevPrice > 0 ? ((currPrice - prevPrice) / prevPrice) * 100 : 0;
    }
    
    const costItemsRanking = [
      { name: '燃油费', value: summary.totalFuelCost, ratio: summary.costStructure.fuelCost },
      { name: '司机工资', value: summary.totalDriverSalary, ratio: summary.costStructure.driverSalary },
      { name: '过路费', value: summary.totalTollCost, ratio: summary.costStructure.tollCost },
      { name: '车辆折旧', value: summary.totalDepreciationCost, ratio: summary.costStructure.depreciationCost },
      { name: '保险摊销', value: summary.totalInsuranceCost, ratio: summary.costStructure.insuranceCost }
    ].sort((a, b) => b.value - a.value);
    
    res.json({
      code: 200,
      message: 'success',
      data: {
        month: reportMonth,
        ...summary,
        costItemsRanking,
        fuelPriceMom: Math.round(fuelPriceMom * 100) / 100,
        prevMonthComparison: {
          totalOrdersChange: prevSummary.totalOrders > 0 
            ? ((summary.totalOrders - prevSummary.totalOrders) / prevSummary.totalOrders * 100).toFixed(2) + '%'
            : '-',
          totalProfitChange: prevSummary.totalProfit > 0
            ? ((summary.totalProfit - prevSummary.totalProfit) / prevSummary.totalProfit * 100).toFixed(2) + '%'
            : '-',
          costPerKmChange: prevSummary.avgCostPerKm > 0
            ? ((summary.avgCostPerKm - prevSummary.avgCostPerKm) / prevSummary.avgCostPerKm * 100).toFixed(2) + '%'
            : '-'
        }
      }
    });
  } catch (error) {
    res.status(500).json({
      code: 500,
      message: error.message
    });
  }
};

exports.getVehicleReport = async (req, res) => {
  try {
    const { month } = req.query;
    
    const orders = await getOrdersByMonth(month);
    
    const vehicleMap = {};
    orders.forEach(order => {
      const vid = order.vehicleId;
      if (!vehicleMap[vid]) {
        vehicleMap[vid] = {
          vehicle: order.vehicle,
          orders: [],
          totalMileage: 0,
          totalFreight: 0,
          totalCost: 0,
          totalProfit: 0,
          totalFuelCost: 0,
          lossCount: 0
        };
      }
      vehicleMap[vid].orders.push(order);
      const tc = order.tripCost;
      if (tc) {
        vehicleMap[vid].totalMileage += parseFloat(order.mileage);
        vehicleMap[vid].totalFreight += parseFloat(order.freight);
        vehicleMap[vid].totalCost += parseFloat(tc.totalCost);
        vehicleMap[vid].totalProfit += parseFloat(tc.grossProfit);
        vehicleMap[vid].totalFuelCost += parseFloat(tc.fuelCost);
        if (tc.isLoss) vehicleMap[vid].lossCount++;
      }
    });
    
    const vehicleList = Object.values(vehicleMap).map(v => ({
      vehicleId: v.vehicle.id,
      plateNumber: v.vehicle.plateNumber,
      vehicleType: v.vehicle.vehicleType,
      orderCount: v.orders.length,
      totalMileage: Math.round(v.totalMileage * 100) / 100,
      totalFreight: Math.round(v.totalFreight * 100) / 100,
      totalCost: Math.round(v.totalCost * 100) / 100,
      totalProfit: Math.round(v.totalProfit * 100) / 100,
      totalFuelCost: Math.round(v.totalFuelCost * 100) / 100,
      avgCostPerKm: v.totalMileage > 0 ? Math.round(v.totalCost / v.totalMileage * 10000) / 10000 : 0,
      profitRate: v.totalFreight > 0 ? Math.round(v.totalProfit / v.totalFreight * 10000) / 100 : 0,
      lossCount: v.lossCount,
      isLoss: v.totalProfit < 0
    }));
    
    vehicleList.sort((a, b) => b.totalProfit - a.totalProfit);
    
    const profitRanking = [...vehicleList].map((v, i) => ({
      rank: i + 1,
      plateNumber: v.plateNumber,
      vehicleType: v.vehicleType,
      totalProfit: v.totalProfit
    }));
    
    const costPerKmRanking = [...vehicleList]
      .filter(v => v.totalMileage > 0)
      .sort((a, b) => a.avgCostPerKm - b.avgCostPerKm)
      .map((v, i) => ({
        rank: i + 1,
        plateNumber: v.plateNumber,
        vehicleType: v.vehicleType,
        avgCostPerKm: v.avgCostPerKm
      }));
    
    res.json({
      code: 200,
      message: 'success',
      data: {
        month: month || '全部',
        vehicleList,
        profitRanking,
        costPerKmRanking
      }
    });
  } catch (error) {
    res.status(500).json({
      code: 500,
      message: error.message
    });
  }
};

exports.getDriverReport = async (req, res) => {
  try {
    const { month } = req.query;
    
    const orders = await getOrdersByMonth(month);
    
    const driverMap = {};
    orders.forEach(order => {
      const did = order.driverId;
      if (!driverMap[did]) {
        driverMap[did] = {
          driver: order.driver,
          orders: [],
          totalMileage: 0,
          totalFreight: 0,
          totalCost: 0,
          totalProfit: 0,
          totalDriverSalary: 0,
          lossCount: 0
        };
      }
      driverMap[did].orders.push(order);
      const tc = order.tripCost;
      if (tc) {
        driverMap[did].totalMileage += parseFloat(order.mileage);
        driverMap[did].totalFreight += parseFloat(order.freight);
        driverMap[did].totalCost += parseFloat(tc.totalCost);
        driverMap[did].totalProfit += parseFloat(tc.grossProfit);
        driverMap[did].totalDriverSalary += parseFloat(tc.driverSalary);
        if (tc.isLoss) driverMap[did].lossCount++;
      }
    });
    
    const driverList = Object.values(driverMap).map(d => ({
      driverId: d.driver.id,
      name: d.driver.name,
      salaryType: d.driver.salaryType,
      orderCount: d.orders.length,
      totalMileage: Math.round(d.totalMileage * 100) / 100,
      totalFreight: Math.round(d.totalFreight * 100) / 100,
      totalCost: Math.round(d.totalCost * 100) / 100,
      totalProfit: Math.round(d.totalProfit * 100) / 100,
      totalDriverSalary: Math.round(d.totalDriverSalary * 100) / 100,
      avgProfitPerTrip: d.orders.length > 0 ? Math.round(d.totalProfit / d.orders.length * 100) / 100 : 0,
      profitRate: d.totalFreight > 0 ? Math.round(d.totalProfit / d.totalFreight * 10000) / 100 : 0,
      lossCount: d.lossCount
    }));
    
    driverList.sort((a, b) => b.totalProfit - a.totalProfit);
    
    res.json({
      code: 200,
      message: 'success',
      data: {
        month: month || '全部',
        driverList
      }
    });
  } catch (error) {
    res.status(500).json({
      code: 500,
      message: error.message
    });
  }
};

exports.getRouteReport = async (req, res) => {
  try {
    const { month } = req.query;
    
    const orders = await getOrdersByMonth(month);
    
    const routeMap = {};
    orders.forEach(order => {
      const route = order.route;
      if (!routeMap[route]) {
        routeMap[route] = {
          route,
          startPoint: order.startPoint,
          endPoint: order.endPoint,
          orders: [],
          totalMileage: 0,
          totalFreight: 0,
          totalCost: 0,
          totalProfit: 0,
          lossCount: 0
        };
      }
      routeMap[route].orders.push(order);
      const tc = order.tripCost;
      if (tc) {
        routeMap[route].totalMileage += parseFloat(order.mileage);
        routeMap[route].totalFreight += parseFloat(order.freight);
        routeMap[route].totalCost += parseFloat(tc.totalCost);
        routeMap[route].totalProfit += parseFloat(tc.grossProfit);
        if (tc.isLoss) routeMap[route].lossCount++;
      }
    });
    
    const routeList = Object.values(routeMap).map(r => ({
      route: r.route,
      startPoint: r.startPoint,
      endPoint: r.endPoint,
      orderCount: r.orders.length,
      avgMileage: r.orders.length > 0 ? Math.round(r.totalMileage / r.orders.length * 100) / 100 : 0,
      avgFreight: r.orders.length > 0 ? Math.round(r.totalFreight / r.orders.length * 100) / 100 : 0,
      avgCost: r.orders.length > 0 ? Math.round(r.totalCost / r.orders.length * 100) / 100 : 0,
      totalMileage: Math.round(r.totalMileage * 100) / 100,
      totalFreight: Math.round(r.totalFreight * 100) / 100,
      totalCost: Math.round(r.totalCost * 100) / 100,
      totalProfit: Math.round(r.totalProfit * 100) / 100,
      avgCostPerKm: r.totalMileage > 0 ? Math.round(r.totalCost / r.totalMileage * 10000) / 10000 : 0,
      profitRate: r.totalFreight > 0 ? Math.round(r.totalProfit / r.totalFreight * 10000) / 100 : 0,
      lossCount: r.lossCount,
      lossRate: r.orders.length > 0 ? Math.round(r.lossCount / r.orders.length * 10000) / 100 : 0,
      isLoss: r.totalProfit < 0
    }));
    
    const profitRanking = [...routeList]
      .sort((a, b) => b.totalProfit - a.totalProfit)
      .map((r, i) => ({
        rank: i + 1,
        route: r.route,
        totalProfit: r.totalProfit,
        orderCount: r.orderCount
      }));
    
    const lossRoutes = routeList
      .filter(r => r.isLoss)
      .sort((a, b) => a.totalProfit - b.totalProfit);
    
    res.json({
      code: 200,
      message: 'success',
      data: {
        month: month || '全部',
        routeList,
        profitRanking,
        lossRoutes
      }
    });
  } catch (error) {
    res.status(500).json({
      code: 500,
      message: error.message
    });
  }
};

exports.getCostTrend = async (req, res) => {
  try {
    const { months = 6 } = req.query;
    
    const monthList = [];
    for (let i = parseInt(months) - 1; i >= 0; i--) {
      monthList.push(moment().subtract(i, 'month').format('YYYY-MM'));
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
        totalFuelCost: Math.round(summary.totalFuelCost * 100) / 100
      });
    }
    
    const fuelPrices = await CostPrice.findAll({
      where: { month: { [Op.in]: monthList } },
      order: [['month', 'ASC']]
    });
    
    const fuelTrend = monthList.map(month => {
      const cp = fuelPrices.find(f => f.month === month);
      return {
        month,
        fuelPrice: cp ? parseFloat(cp.fuelPrice) : null
      };
    });
    
    for (let i = 1; i < fuelTrend.length; i++) {
      const curr = fuelTrend[i];
      const prev = fuelTrend[i - 1];
      if (curr.fuelPrice && prev.fuelPrice && prev.fuelPrice > 0) {
        curr.momChange = Math.round((curr.fuelPrice - prev.fuelPrice) * 100) / 100;
        curr.momRate = Math.round((curr.fuelPrice - prev.fuelPrice) / prev.fuelPrice * 10000) / 100;
      }
    }
    
    res.json({
      code: 200,
      message: 'success',
      data: {
        costTrend: trend,
        fuelTrend
      }
    });
  } catch (error) {
    res.status(500).json({
      code: 500,
      message: error.message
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
        name: '燃油费',
        value: Math.round(summary.totalFuelCost * 100) / 100,
        ratio: Math.round(summary.costStructure.fuelCost * 100) / 100,
        color: '#FF6B6B'
      },
      {
        name: '司机工资',
        value: Math.round(summary.totalDriverSalary * 100) / 100,
        ratio: Math.round(summary.costStructure.driverSalary * 100) / 100,
        color: '#4ECDC4'
      },
      {
        name: '过路费',
        value: Math.round(summary.totalTollCost * 100) / 100,
        ratio: Math.round(summary.costStructure.tollCost * 100) / 100,
        color: '#45B7D1'
      },
      {
        name: '车辆折旧',
        value: Math.round(summary.totalDepreciationCost * 100) / 100,
        ratio: Math.round(summary.costStructure.depreciationCost * 100) / 100,
        color: '#96CEB4'
      },
      {
        name: '保险摊销',
        value: Math.round(summary.totalInsuranceCost * 100) / 100,
        ratio: Math.round(summary.costStructure.insuranceCost * 100) / 100,
        color: '#FFEAA7'
      }
    ].sort((a, b) => b.value - a.value);
    
    res.json({
      code: 200,
      message: 'success',
      data: {
        month: month || '全部',
        totalCost: Math.round(summary.totalCost * 100) / 100,
        avgCostPerKm: Math.round(summary.avgCostPerKm * 10000) / 10000,
        costDetails,
        topCostItem: costDetails[0]
      }
    });
  } catch (error) {
    res.status(500).json({
      code: 500,
      message: error.message
    });
  }
};

exports.getDashboard = async (req, res) => {
  try {
    const { month } = req.query;
    const reportMonth = month || moment().format('YYYY-MM');
    
    const orders = await getOrdersByMonth(reportMonth);
    const summary = aggregateCosts(orders);
    
    const lossOrders = orders.filter(o => o.tripCost && o.tripCost.isLoss);
    
    const runningOrders = await TransportOrder.count({
      where: { status: 'running' }
    });
    
    const totalVehicles = await Vehicle.count({ where: { status: 1 } });
    const totalDrivers = await Driver.count({ where: { status: 1 } });
    
    const costDetails = [
      { name: '燃油费', value: summary.totalFuelCost },
      { name: '司机工资', value: summary.totalDriverSalary },
      { name: '过路费', value: summary.totalTollCost },
      { name: '车辆折旧', value: summary.totalDepreciationCost },
      { name: '保险摊销', value: summary.totalInsuranceCost }
    ].sort((a, b) => b.value - a.value);
    
    res.json({
      code: 200,
      message: 'success',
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
          lossRate: summary.totalOrders > 0 ? Math.round(summary.lossCount / summary.totalOrders * 10000) / 100 : 0
        },
        topCostItem: costDetails[0],
        latestLossOrders: lossOrders.slice(0, 5).map(o => ({
          id: o.id,
          orderNo: o.orderNo,
          route: o.route,
          freight: parseFloat(o.freight),
          totalCost: o.tripCost ? parseFloat(o.tripCost.totalCost) : 0,
          grossProfit: o.tripCost ? parseFloat(o.tripCost.grossProfit) : 0,
          plateNumber: o.vehicle ? o.vehicle.plateNumber : '',
          driverName: o.driver ? o.driver.name : ''
        }))
      }
    });
  } catch (error) {
    res.status(500).json({
      code: 500,
      message: error.message
    });
  }
};
