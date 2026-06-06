const sqlite3 = require('sqlite3').verbose();
const { calculateTripCost } = require('./utils/costCalculator');
const Vehicle = require('./models/Vehicle');
const Driver = require('./models/Driver');
const TransportOrder = require('./models/TransportOrder');
const TripCost = require('./models/TripCost');
const sequelize = require('./config/database');
const moment = require('moment');

function generateOrderNo(date) {
  const d = moment(date).format('YYYYMMDD');
  const random = Math.floor(Math.random() * 10000).toString().padStart(4, '0');
  return `YD${d}${random}`;
}

async function createTestData() {
  console.log('=== 创建测试数据来复现问题 ===\n');
  
  await sequelize.authenticate();
  
  const vehicle1 = await Vehicle.findByPk(1);
  const vehicle2 = await Vehicle.findByPk(2);
  const vehicle3 = await Vehicle.findByPk(3);
  const driver1 = await Driver.findByPk(1);
  const driver2 = await Driver.findByPk(2);
  const driver3 = await Driver.findByPk(3);
  
  // 1. 创建零里程订单（空驶回车）
  console.log('1. 创建零里程订单（空驶回车）...');
  const order1 = await TransportOrder.create({
    orderNo: generateOrderNo('2026-05-15'),
    vehicleId: 1,
    driverId: 1,
    startPoint: '上海',
    endPoint: '上海',
    route: '上海-上海',
    mileage: 0,
    cargoWeight: 0,
    freight: 0,
    departDate: '2026-05-15',
    arriveDate: '2026-05-15',
    status: 'completed',
    remarks: '空驶回车，没有拉货'
  });
  
  const costData1 = await calculateTripCost(order1, vehicle1, driver1);
  costData1.orderId = order1.id;
  await TripCost.create(costData1);
  
  console.log('   零里程订单创建成功，ID:', order1.id);
  console.log('   订单线路:', order1.route);
  console.log('   订单里程:', order1.mileage);
  console.log('   订单成本:', costData1.totalCost);
  console.log('   单公里成本:', costData1.costPerKm);
  console.log();
  
  // 2. 创建跨线路订单
  console.log('2. 创建跨线路订单（杭州->上海->南京）...');
  const order2 = await TransportOrder.create({
    orderNo: generateOrderNo('2026-05-20'),
    vehicleId: 2,
    driverId: 2,
    startPoint: '杭州',
    endPoint: '南京',
    route: '杭州-上海,上海-南京',
    mileage: 500,
    cargoWeight: 5,
    freight: 4500,
    departDate: '2026-05-20',
    arriveDate: '2026-05-21',
    status: 'completed',
    remarks: '跨线路运输，途经上海'
  });
  
  const costData2 = await calculateTripCost(order2, vehicle2, driver2);
  costData2.orderId = order2.id;
  await TripCost.create(costData2);
  
  console.log('   跨线路订单创建成功，ID:', order2.id);
  console.log('   订单线路:', order2.route);
  console.log('   订单里程:', order2.mileage);
  console.log('   订单成本:', costData2.totalCost);
  console.log();
  
  // 3. 创建近零里程订单（挪车）
  console.log('3. 创建近零里程订单（0.5公里，挪车）...');
  const order3 = await TransportOrder.create({
    orderNo: generateOrderNo('2026-05-25'),
    vehicleId: 3,
    driverId: 3,
    startPoint: '杭州',
    endPoint: '杭州',
    route: '杭州-杭州',
    mileage: 0.5,
    cargoWeight: 0,
    freight: 0,
    departDate: '2026-05-25',
    arriveDate: '2026-05-25',
    status: 'completed',
    remarks: '场内挪车'
  });
  
  const costData3 = await calculateTripCost(order3, vehicle3, driver3);
  costData3.orderId = order3.id;
  await TripCost.create(costData3);
  
  console.log('   近零里程订单创建成功，ID:', order3.id);
  console.log('   订单里程:', order3.mileage);
  console.log('   订单成本:', costData3.totalCost);
  console.log('   单公里成本:', costData3.costPerKm);
  console.log();
  
  console.log('=== 测试数据创建完成 ===\n');
  console.log('现在可以查看报表来复现问题：');
  console.log('1. 零里程订单会导致浙A12345的单公里成本异常');
  console.log('2. 跨线路订单 \"杭州-上海,上海-南京\" 会在按线路汇总时被重复计算');
  console.log();
  
  process.exit(0);
}

createTestData().catch(err => {
  console.error('创建测试数据失败:', err);
  process.exit(1);
});
