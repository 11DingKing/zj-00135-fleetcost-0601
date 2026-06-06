const sequelize = require("../config/database");
const Vehicle = require("../models/Vehicle");
const Driver = require("../models/Driver");
const CostPrice = require("../models/CostPrice");
const TransportOrder = require("../models/TransportOrder");
const TripCost = require("../models/TripCost");
const { calculateTripCost } = require("../utils/costCalculator");

async function seed() {
  console.log("开始同步数据库...");
  await sequelize.sync({ force: true });
  console.log("数据库同步完成！");

  console.log("\n开始插入车辆数据...");
  const vehicles = await Vehicle.bulkCreate([
    {
      plateNumber: "浙A12345",
      vehicleType: "4.2米厢货",
      fuelConsumption: 12.5,
      monthlyInsurance: 800,
      monthlyDepreciation: 2500,
      status: 1,
    },
    {
      plateNumber: "浙A67890",
      vehicleType: "6.8米高栏",
      fuelConsumption: 18.0,
      monthlyInsurance: 1200,
      monthlyDepreciation: 3800,
      status: 1,
    },
    {
      plateNumber: "浙A11111",
      vehicleType: "9.6米平板",
      fuelConsumption: 25.0,
      monthlyInsurance: 1800,
      monthlyDepreciation: 5200,
      status: 1,
    },
    {
      plateNumber: "浙A22222",
      vehicleType: "4.2米厢货",
      fuelConsumption: 13.0,
      monthlyInsurance: 850,
      monthlyDepreciation: 2600,
      status: 1,
    },
    {
      plateNumber: "浙A33333",
      vehicleType: "6.8米高栏",
      fuelConsumption: 17.5,
      monthlyInsurance: 1250,
      monthlyDepreciation: 3900,
      status: 1,
    },
  ]);
  console.log(`插入 ${vehicles.length} 台车辆数据完成！`);

  console.log("\n开始插入司机数据...");
  const drivers = await Driver.bulkCreate([
    { name: "张三", phone: "13800138001", salaryType: "mileage", salaryRate: 1.2, status: 1 },
    { name: "李四", phone: "13800138002", salaryType: "mileage", salaryRate: 1.5, status: 1 },
    { name: "王五", phone: "13800138003", salaryType: "trip", salaryRate: 300, status: 1 },
    { name: "赵六", phone: "13800138004", salaryType: "mileage", salaryRate: 1.3, status: 1 },
    { name: "钱七", phone: "13800138005", salaryType: "trip", salaryRate: 500, status: 1 },
  ]);
  console.log(`插入 ${drivers.length} 个司机数据完成！`);

  console.log("\n开始插入成本单价数据...");
  const costPrices = await CostPrice.bulkCreate([
    { month: "2026-01", fuelPrice: 7.2, laborPrice: 300, tollRate: 0.8 },
    { month: "2026-02", fuelPrice: 7.35, laborPrice: 300, tollRate: 0.8 },
    { month: "2026-03", fuelPrice: 7.5, laborPrice: 320, tollRate: 0.82 },
    { month: "2026-04", fuelPrice: 7.65, laborPrice: 320, tollRate: 0.82 },
    { month: "2026-05", fuelPrice: 7.85, laborPrice: 350, tollRate: 0.85 },
    { month: "2026-06", fuelPrice: 8.05, laborPrice: 350, tollRate: 0.85 },
  ]);
  console.log(`插入 ${costPrices.length} 个月成本单价数据完成！`);

  console.log("\n开始插入运输单数据...");

  const routes = [
    { start: "杭州", end: "上海", mileage: 180, weight: 3, freight: 1200 },
    { start: "杭州", end: "南京", mileage: 320, weight: 5, freight: 2800 },
    { start: "杭州", end: "苏州", mileage: 160, weight: 4, freight: 1500 },
    { start: "杭州", end: "宁波", mileage: 160, weight: 3.5, freight: 1300 },
    { start: "杭州", end: "温州", mileage: 380, weight: 6, freight: 3500 },
    { start: "杭州", end: "合肥", mileage: 420, weight: 8, freight: 4200 },
    { start: "杭州", end: "金华", mileage: 180, weight: 5, freight: 1600 },
    { start: "杭州", end: "无锡", mileage: 200, weight: 4.5, freight: 1800 },
  ];

  const orders = [];
  let orderIndex = 1;

  for (let m = 4; m <= 6; m++) {
    const month = m.toString().padStart(2, "0");
    const daysInMonth = m === 6 ? 5 : 30;

    for (let d = 1; d <= daysInMonth; d++) {
      const day = d.toString().padStart(2, "0");
      const date = `2026-${month}-${day}`;

      const numOrders = Math.floor(Math.random() * 3) + 2;

      for (let i = 0; i < numOrders; i++) {
        const route = routes[Math.floor(Math.random() * routes.length)];
        const vehicle = vehicles[Math.floor(Math.random() * vehicles.length)];
        const driver = drivers[Math.floor(Math.random() * drivers.length)];

        const mileageVariation = route.mileage * (0.95 + Math.random() * 0.1);
        const weightVariation = route.weight * (0.8 + Math.random() * 0.4);
        const isLoss = Math.random() < 0.15;
        const freightVariation = isLoss
          ? route.freight * (0.4 + Math.random() * 0.25)
          : route.freight * (0.85 + Math.random() * 0.3);

        const arriveDay = d + (Math.random() > 0.7 ? 1 : 0);
        const arriveDate =
          arriveDay <= daysInMonth
            ? `2026-${month}-${arriveDay.toString().padStart(2, "0")}`
            : null;

        let status = "completed";
        if (m === 6 && d > 3) {
          status = Math.random() > 0.3 ? "completed" : "running";
        }

        const order = await TransportOrder.create({
          orderNo: `YD2026${month}${day}${orderIndex.toString().padStart(4, "0")}`,
          vehicleId: vehicle.id,
          driverId: driver.id,
          startPoint: route.start,
          endPoint: route.end,
          route: `${route.start}-${route.end}`,
          mileage: Math.round(mileageVariation * 100) / 100,
          cargoWeight: Math.round(weightVariation * 100) / 100,
          freight: Math.round(freightVariation * 100) / 100,
          departDate: date,
          arriveDate: status === "completed" ? arriveDate || date : null,
          status: status,
          remarks: "",
        });

        order.vehicle = vehicle;
        order.driver = driver;

        const costData = await calculateTripCost(order, vehicle, driver);
        costData.orderId = order.id;
        await TripCost.create(costData);

        orders.push(order);
        orderIndex++;
      }
    }
  }

  console.log(`插入 ${orders.length} 条运输单数据完成！`);

  const lossCount = await TripCost.count({ where: { isLoss: true } });
  console.log(`\n数据统计：`);
  console.log(`- 车辆：${vehicles.length} 台`);
  console.log(`- 司机：${drivers.length} 人`);
  console.log(`- 成本单价：${costPrices.length} 个月`);
  console.log(`- 运输单：${orders.length} 单`);
  console.log(`- 亏本趟次：${lossCount} 单`);

  console.log("\n种子数据插入完成！");
  process.exit(0);
}

seed().catch((err) => {
  console.error("种子数据插入失败：", err);
  process.exit(1);
});
