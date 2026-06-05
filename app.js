const express = require("express");
const cors = require("cors");
const sequelize = require("./config/database");

const vehicleRoutes = require("./routes/vehicles");
const driverRoutes = require("./routes/drivers");
const costPriceRoutes = require("./routes/costPrices");
const transportOrderRoutes = require("./routes/transportOrders");
const reportRoutes = require("./routes/reports");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get("/", (req, res) => {
  res.json({
    code: 200,
    message: "公路运输企业成本核算系统 API 服务运行正常",
    data: {
      version: "1.0.0",
      endpoints: {
        vehicles: "/api/vehicles",
        drivers: "/api/drivers",
        costPrices: "/api/cost-prices",
        transportOrders: "/api/transport-orders",
        reports: "/api/reports",
      },
    },
  });
});

app.use("/api/vehicles", vehicleRoutes);
app.use("/api/drivers", driverRoutes);
app.use("/api/cost-prices", costPriceRoutes);
app.use("/api/transport-orders", transportOrderRoutes);
app.use("/api/reports", reportRoutes);

app.use((req, res) => {
  res.status(404).json({
    code: 404,
    message: "接口不存在",
  });
});

app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({
    code: 500,
    message: "服务器内部错误",
    error: err.message,
  });
});

async function startServer() {
  try {
    await sequelize.authenticate();
    console.log("数据库连接成功！");

    await sequelize.sync();
    console.log("数据库同步完成！");

    app.listen(PORT, () => {
      console.log(`\n========================================`);
      console.log(`  公路运输企业成本核算系统`);
      console.log(`  服务已启动，端口：${PORT}`);
      console.log(`  服务地址：http://localhost:${PORT}`);
      console.log(`========================================\n`);
      console.log(`API 接口列表：`);
      console.log(`  GET    /api/vehicles          - 车辆列表`);
      console.log(`  POST   /api/vehicles          - 新增车辆`);
      console.log(`  GET    /api/vehicles/:id      - 车辆详情`);
      console.log(`  PUT    /api/vehicles/:id      - 更新车辆`);
      console.log(`  DELETE /api/vehicles/:id      - 停用车辆`);
      console.log(``);
      console.log(`  GET    /api/drivers           - 司机列表`);
      console.log(`  POST   /api/drivers           - 新增司机`);
      console.log(``);
      console.log(`  GET    /api/cost-prices       - 成本单价列表`);
      console.log(`  POST   /api/cost-prices       - 新增成本单价`);
      console.log(`  POST   /api/cost-prices/adjust-fuel - 调整油价并重算`);
      console.log(`  GET    /api/cost-prices/trend - 油价趋势`);
      console.log(``);
      console.log(`  GET    /api/transport-orders  - 运输单列表`);
      console.log(`  GET    /api/transport-orders/loss - 亏本趟次`);
      console.log(`  POST   /api/transport-orders/estimate - 接单成本预估`);
      console.log(`  POST   /api/transport-orders  - 新增运输单`);
      console.log(`  POST   /api/transport-orders/:id/complete - 完成订单`);
      console.log(`  POST   /api/transport-orders/:id/recalculate - 重算成本`);
      console.log(``);
      console.log(`  GET    /api/reports/dashboard - 首页概览`);
      console.log(`  GET    /api/reports/monthly-summary - 月度汇总`);
      console.log(`  GET    /api/reports/profit-deviation - 预估偏差分析`);
      console.log(`  GET    /api/reports/vehicle   - 车辆报表`);
      console.log(`  GET    /api/reports/driver    - 司机报表`);
      console.log(`  GET    /api/reports/route     - 线路报表`);
      console.log(`  GET    /api/reports/cost-trend - 成本趋势`);
      console.log(`  GET    /api/reports/cost-analysis - 成本分析`);
      console.log(`\n`);
    });
  } catch (error) {
    console.error("启动失败：", error);
    process.exit(1);
  }
}

startServer();
