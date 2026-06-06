const express = require("express");
const router = express.Router();
const costPriceController = require("../controllers/costPriceController");

router.get("/", costPriceController.getAllCostPrices);
router.get("/trend", costPriceController.getFuelPriceTrend);
router.get("/:month", costPriceController.getCostPriceByMonth);
router.post("/", costPriceController.createCostPrice);
router.post("/adjust-fuel", costPriceController.adjustFuelPrice);
router.put("/:month", costPriceController.updateCostPrice);
router.delete("/:month", costPriceController.deleteCostPrice);

module.exports = router;
