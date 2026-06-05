const express = require("express");
const router = express.Router();
const transportOrderController = require("../controllers/transportOrderController");

router.get("/", transportOrderController.getAllOrders);
router.get("/loss", transportOrderController.getLossOrders);
router.post("/estimate", transportOrderController.estimateCost);
router.get("/:id", transportOrderController.getOrderById);
router.post("/", transportOrderController.createOrder);
router.put("/:id", transportOrderController.updateOrder);
router.post("/:id/complete", transportOrderController.completeOrder);
router.post("/:id/recalculate", transportOrderController.recalculateCost);
router.delete("/:id", transportOrderController.deleteOrder);

module.exports = router;
