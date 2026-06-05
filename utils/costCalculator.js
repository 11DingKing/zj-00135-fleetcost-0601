const moment = require('moment');
const CostPrice = require('../models/CostPrice');
const Vehicle = require('../models/Vehicle');
const Driver = require('../models/Driver');

async function getCostPriceByMonth(month) {
  let costPrice = await CostPrice.findOne({ where: { month } });
  if (!costPrice) {
    const latest = await CostPrice.findOne({
      order: [['month', 'DESC']]
    });
    if (!latest) {
      throw new Error('未找到成本单价配置，请先设置当月成本单价');
    }
    costPrice = latest;
  }
  return costPrice;
}

function getMonthFromDate(dateStr) {
  return moment(dateStr).format('YYYY-MM');
}

async function calculateTripCost(order, vehicle, driver, costPrice) {
  const mileage = parseFloat(order.mileage);
  const freight = parseFloat(order.freight);
  
  const month = getMonthFromDate(order.departDate);
  const cp = costPrice || await getCostPriceByMonth(month);
  
  const fuelConsumption = parseFloat(vehicle.fuelConsumption);
  const fuelPrice = parseFloat(cp.fuelPrice);
  const tollRate = parseFloat(cp.tollRate);
  const monthlyInsurance = parseFloat(vehicle.monthlyInsurance);
  const monthlyDepreciation = parseFloat(vehicle.monthlyDepreciation);
  
  const fuelCost = (mileage / 100) * fuelConsumption * fuelPrice;
  
  let driverSalary = 0;
  if (driver.salaryType === 'mileage') {
    driverSalary = mileage * parseFloat(driver.salaryRate);
  } else if (driver.salaryType === 'trip') {
    driverSalary = parseFloat(driver.salaryRate);
  }
  
  const tollCost = mileage * tollRate;
  
  const daysInMonth = moment(order.departDate).daysInMonth();
  const tripDays = order.arriveDate 
    ? Math.max(1, moment(order.arriveDate).diff(moment(order.departDate), 'days') + 1)
    : 1;
  
  const depreciationCost = (monthlyDepreciation / daysInMonth) * tripDays;
  const insuranceCost = (monthlyInsurance / daysInMonth) * tripDays;
  
  const totalCost = fuelCost + driverSalary + tollCost + depreciationCost + insuranceCost;
  const grossProfit = freight - totalCost;
  const profitRate = freight > 0 ? (grossProfit / freight) * 100 : 0;
  const costPerKm = mileage > 0 ? totalCost / mileage : 0;
  const isLoss = grossProfit < 0;
  
  return {
    fuelCost: Math.round(fuelCost * 100) / 100,
    driverSalary: Math.round(driverSalary * 100) / 100,
    tollCost: Math.round(tollCost * 100) / 100,
    depreciationCost: Math.round(depreciationCost * 100) / 100,
    insuranceCost: Math.round(insuranceCost * 100) / 100,
    otherCost: 0,
    totalCost: Math.round(totalCost * 100) / 100,
    grossProfit: Math.round(grossProfit * 100) / 100,
    profitRate: Math.round(profitRate * 100) / 100,
    costPerKm: Math.round(costPerKm * 10000) / 10000,
    isLoss,
    fuelPriceUsed: fuelPrice,
    costMonth: month
  };
}

async function recalculateAllRunningOrders(newFuelPrice, month) {
  const TransportOrder = require('../models/TransportOrder');
  const TripCost = require('../models/TripCost');
  const { Op } = require('sequelize');
  
  const runningOrders = await TransportOrder.findAll({
    where: {
      status: 'running',
      departDate: {
        [Op.gte]: `${month}-01`
      }
    },
    include: [
      { model: Vehicle, as: 'vehicle' },
      { model: Driver, as: 'driver' }
    ]
  });
  
  const results = [];
  for (const order of runningOrders) {
    const costPrice = await getCostPriceByMonth(getMonthFromDate(order.departDate));
    costPrice.fuelPrice = newFuelPrice;
    
    const costData = await calculateTripCost(order, order.vehicle, order.driver, costPrice);
    
    let tripCost = await TripCost.findOne({ where: { orderId: order.id } });
    if (tripCost) {
      await tripCost.update(costData);
    } else {
      costData.orderId = order.id;
      tripCost = await TripCost.create(costData);
    }
    
    results.push({
      orderId: order.id,
      orderNo: order.orderNo,
      ...costData
    });
  }
  
  return results;
}

module.exports = {
  calculateTripCost,
  getCostPriceByMonth,
  getMonthFromDate,
  recalculateAllRunningOrders
};
