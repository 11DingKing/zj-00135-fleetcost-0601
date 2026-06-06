const axios = require("axios");
const BASE_URL = "http://localhost:3000";

async function checkReports() {
  console.log("=== 查看三个口径的报表数据 ===\n");

  // 1. 月度汇总
  const monthly = await axios.get(BASE_URL + "/api/reports/monthly-summary?month=2026-05");
  console.log("1. 月度汇总:");
  console.log("   总成本:", monthly.data.data.totalCost);
  console.log("   总里程:", monthly.data.data.totalMileage);
  console.log("   单公里成本:", monthly.data.data.avgCostPerKm);
  console.log();

  // 2. 车辆报表
  const vehicle = await axios.get(BASE_URL + "/api/reports/vehicle?month=2026-05");
  console.log("2. 车辆报表:");
  const vTotal = vehicle.data.data.vehicleList.reduce((s, v) => s + v.totalCost, 0);
  console.log("   所有车辆总成本之和:", vTotal);
  vehicle.data.data.vehicleList.forEach((v) => {
    if (
      v.plateNumber === "浙A12345" ||
      v.plateNumber === "浙A67890" ||
      v.plateNumber === "浙A11111"
    ) {
      console.log(
        "   " +
          v.plateNumber +
          ": 里程=" +
          v.totalMileage +
          ", 成本=" +
          v.totalCost +
          ", 单公里=" +
          v.avgCostPerKm
      );
    }
  });
  console.log();

  // 3. 司机报表
  const driver = await axios.get(BASE_URL + "/api/reports/driver?month=2026-05");
  console.log("3. 司机报表:");
  const dTotal = driver.data.data.driverList.reduce((s, d) => s + d.totalCost, 0);
  console.log("   所有司机总成本之和:", dTotal);
  console.log();

  // 4. 线路报表
  const route = await axios.get(BASE_URL + "/api/reports/route?month=2026-05");
  console.log("4. 线路报表:");
  const rTotal = route.data.data.routeList.reduce((s, r) => s + r.totalCost, 0);
  console.log("   所有线路总成本之和:", rTotal);
  route.data.data.routeList.forEach((r) => {
    if (
      r.route.includes("上海") ||
      r.route.includes("南京") ||
      r.route.includes("杭州-杭州") ||
      r.route.includes(",")
    ) {
      console.log(
        "   " +
          r.route +
          ": 订单数=" +
          r.orderCount +
          ", 里程=" +
          r.totalMileage +
          ", 成本=" +
          r.totalCost +
          ", 单公里=" +
          r.avgCostPerKm
      );
    }
  });
  console.log();

  console.log("=== 问题分析 ===");
  console.log("月度汇总总成本:", monthly.data.data.totalCost);
  console.log("车辆汇总总成本:", vTotal);
  console.log("司机汇总总成本:", dTotal);
  console.log("线路汇总总成本:", rTotal);
  console.log();

  const isMatch =
    Math.abs(monthly.data.data.totalCost - vTotal) < 0.01 &&
    Math.abs(vTotal - dTotal) < 0.01 &&
    Math.abs(dTotal - rTotal) < 0.01;
  console.log("三个口径是否一致:", isMatch ? "是" : "否");
  console.log();

  if (Math.abs(rTotal - vTotal) > 0.01) {
    console.log("⚠️  线路汇总与车辆汇总不一致，差额:", (rTotal - vTotal).toFixed(2));
    console.log("   这是因为跨线路订单被重复计算了！");
  }

  const zA12345 = vehicle.data.data.vehicleList.find((v) => v.plateNumber === "浙A12345");
  if (zA12345) {
    console.log();
    console.log("⚠️  浙A12345单公里成本分析:");
    console.log("   总里程:", zA12345.totalMileage);
    console.log("   总成本:", zA12345.totalCost);
    console.log("   单公里成本:", zA12345.avgCostPerKm);
    console.log("   (包含了零里程订单的成本106.45元，但里程没有增加)");
  }

  const zA11111 = vehicle.data.data.vehicleList.find((v) => v.plateNumber === "浙A11111");
  if (zA11111) {
    console.log();
    console.log("⚠️  浙A11111单公里成本分析:");
    console.log("   总里程:", zA11111.totalMileage);
    console.log("   总成本:", zA11111.totalCost);
    console.log("   单公里成本:", zA11111.avgCostPerKm);
    console.log("   (包含了近零里程订单，分母太小导致单公里成本偏高/偏低)");
  }
}

checkReports().catch((err) => {
  console.error("查询失败:", err.response ? err.response.data : err.message);
});
