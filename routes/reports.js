const express = require("express");
const router = express.Router();
const reportController = require("../controllers/reportController");

router.get("/dashboard", reportController.getDashboard);
router.get("/monthly-summary", reportController.getMonthlySummary);
router.get("/profit-deviation", reportController.getProfitDeviationReport);
router.get("/vehicle", reportController.getVehicleReport);
router.get("/driver", reportController.getDriverReport);
router.get("/route", reportController.getRouteReport);
router.get("/cost-trend", reportController.getCostTrend);
router.get("/cost-analysis", reportController.getCostAnalysis);

module.exports = router;
