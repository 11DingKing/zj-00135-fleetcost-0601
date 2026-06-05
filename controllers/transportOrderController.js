const TransportOrder = require("../models/TransportOrder");
const TripCost = require("../models/TripCost");
const Vehicle = require("../models/Vehicle");
const Driver = require("../models/Driver");
const {
  calculateTripCost,
  estimateTripCost,
  getMonthFromDate,
} = require("../utils/costCalculator");
const { Op } = require("sequelize");
const moment = require("moment");

function generateOrderNo() {
  const date = moment().format("YYYYMMDD");
  const random = Math.floor(Math.random() * 10000)
    .toString()
    .padStart(4, "0");
  return `YD${date}${random}`;
}

exports.getAllOrders = async (req, res) => {
  try {
    const {
      status,
      vehicleId,
      driverId,
      route,
      month,
      isLoss,
      page = 1,
      pageSize = 20,
    } = req.query;
    const where = {};

    if (status) {
      where.status = status;
    }
    if (vehicleId) {
      where.vehicleId = vehicleId;
    }
    if (driverId) {
      where.driverId = driverId;
    }
    if (route) {
      where.route = { [Op.like]: `%${route}%` };
    }
    if (month) {
      where.departDate = {
        [Op.gte]: `${month}-01`,
        [Op.lte]: `${month}-31`,
      };
    }

    const tripCostWhere = {};
    if (isLoss !== undefined) {
      tripCostWhere.isLoss = isLoss === "true";
    }

    const { count, rows } = await TransportOrder.findAndCountAll({
      where,
      include: [
        { model: Vehicle, as: "vehicle" },
        { model: Driver, as: "driver" },
        {
          model: TripCost,
          as: "tripCost",
          where:
            Object.keys(tripCostWhere).length > 0 ? tripCostWhere : undefined,
        },
      ],
      order: [["id", "DESC"]],
      limit: parseInt(pageSize),
      offset: (parseInt(page) - 1) * parseInt(pageSize),
    });

    const lossCount = await TripCost.count({
      where: { isLoss: true },
      include: [
        {
          model: TransportOrder,
          as: "order",
          where,
        },
      ],
    });

    res.json({
      code: 200,
      message: "success",
      data: {
        list: rows,
        total: count,
        page: parseInt(page),
        pageSize: parseInt(pageSize),
        lossCount,
      },
    });
  } catch (error) {
    res.status(500).json({
      code: 500,
      message: error.message,
    });
  }
};

exports.getOrderById = async (req, res) => {
  try {
    const order = await TransportOrder.findByPk(req.params.id, {
      include: [
        { model: Vehicle, as: "vehicle" },
        { model: Driver, as: "driver" },
        { model: TripCost, as: "tripCost" },
      ],
    });

    if (!order) {
      return res.status(404).json({
        code: 404,
        message: "运输单不存在",
      });
    }

    res.json({
      code: 200,
      message: "success",
      data: order,
    });
  } catch (error) {
    res.status(500).json({
      code: 500,
      message: error.message,
    });
  }
};

exports.createOrder = async (req, res) => {
  try {
    const {
      vehicleId,
      driverId,
      startPoint,
      endPoint,
      mileage,
      cargoWeight,
      freight,
      departDate,
      arriveDate,
      remarks,
      expectedProfitRate,
    } = req.body;

    if (
      !vehicleId ||
      !driverId ||
      !startPoint ||
      !endPoint ||
      !mileage ||
      !cargoWeight ||
      !freight ||
      !departDate
    ) {
      return res.status(400).json({
        code: 400,
        message: "车辆、司机、起点、终点、里程、货重、运费、发车日期为必填项",
      });
    }

    const vehicle = await Vehicle.findByPk(vehicleId);
    if (!vehicle || vehicle.status !== 1) {
      return res.status(400).json({
        code: 400,
        message: "所选车辆不存在或已停用",
      });
    }

    const driver = await Driver.findByPk(driverId);
    if (!driver || driver.status !== 1) {
      return res.status(400).json({
        code: 400,
        message: "所选司机不存在或已离职",
      });
    }

    const estimateData = await estimateTripCost({
      vehicleId,
      driverId,
      mileage,
      cargoWeight,
      freight,
      departDate,
      arriveDate,
      expectedProfitRate,
    });

    const route = `${startPoint}-${endPoint}`;
    const orderNo = generateOrderNo();

    const order = await TransportOrder.create({
      orderNo,
      vehicleId,
      driverId,
      startPoint,
      endPoint,
      route,
      mileage,
      cargoWeight,
      freight,
      departDate,
      arriveDate: arriveDate || null,
      status: arriveDate ? "completed" : "running",
      remarks: remarks || "",
    });

    const costData = await calculateTripCost(
      order,
      vehicle,
      driver,
      null,
      estimateData,
    );
    costData.orderId = order.id;
    await TripCost.create(costData);

    const result = await TransportOrder.findByPk(order.id, {
      include: [
        { model: Vehicle, as: "vehicle" },
        { model: Driver, as: "driver" },
        { model: TripCost, as: "tripCost" },
      ],
    });

    res.json({
      code: 200,
      message: estimateData.isBelowBreakEven
        ? "创建成功，但运费低于保本线，请谨慎接单"
        : "创建成功",
      data: result,
      estimate: estimateData,
    });
  } catch (error) {
    res.status(500).json({
      code: 500,
      message: error.message,
    });
  }
};

exports.updateOrder = async (req, res) => {
  try {
    const order = await TransportOrder.findByPk(req.params.id);
    if (!order) {
      return res.status(404).json({
        code: 404,
        message: "运输单不存在",
      });
    }

    const {
      vehicleId,
      driverId,
      startPoint,
      endPoint,
      mileage,
      cargoWeight,
      freight,
      departDate,
      arriveDate,
      status,
      remarks,
      expectedProfitRate,
    } = req.body;

    const newVehicleId = vehicleId || order.vehicleId;
    const newDriverId = driverId || order.driverId;

    const vehicle = await Vehicle.findByPk(newVehicleId);
    const driver = await Driver.findByPk(newDriverId);

    const newStartPoint = startPoint || order.startPoint;
    const newEndPoint = endPoint || order.endPoint;
    const newRoute = `${newStartPoint}-${newEndPoint}`;

    const newMileage = mileage || order.mileage;
    const newCargoWeight = cargoWeight || order.cargoWeight;
    const newFreight = freight || order.freight;
    const newDepartDate = departDate || order.departDate;
    const newArriveDate =
      arriveDate !== undefined ? arriveDate : order.arriveDate;

    let newStatus = status || order.status;
    if (newArriveDate && newStatus === "running") {
      newStatus = "completed";
    }

    await order.update({
      vehicleId: newVehicleId,
      driverId: newDriverId,
      startPoint: newStartPoint,
      endPoint: newEndPoint,
      route: newRoute,
      mileage: newMileage,
      cargoWeight: newCargoWeight,
      freight: newFreight,
      departDate: newDepartDate,
      arriveDate: newArriveDate,
      status: newStatus,
      remarks: remarks !== undefined ? remarks : order.remarks,
    });

    const estimateData = await estimateTripCost({
      vehicleId: newVehicleId,
      driverId: newDriverId,
      mileage: newMileage,
      cargoWeight: newCargoWeight,
      freight: newFreight,
      departDate: newDepartDate,
      arriveDate: newArriveDate,
      expectedProfitRate,
    });

    const costData = await calculateTripCost(
      order,
      vehicle,
      driver,
      null,
      estimateData,
    );

    let tripCost = await TripCost.findOne({ where: { orderId: order.id } });
    if (tripCost) {
      await tripCost.update(costData);
    } else {
      costData.orderId = order.id;
      tripCost = await TripCost.create(costData);
    }

    const result = await TransportOrder.findByPk(order.id, {
      include: [
        { model: Vehicle, as: "vehicle" },
        { model: Driver, as: "driver" },
        { model: TripCost, as: "tripCost" },
      ],
    });

    res.json({
      code: 200,
      message: estimateData.isBelowBreakEven
        ? "更新成功，但运费低于保本线，请谨慎"
        : "更新成功",
      data: result,
      estimate: estimateData,
    });
  } catch (error) {
    res.status(500).json({
      code: 500,
      message: error.message,
    });
  }
};

exports.completeOrder = async (req, res) => {
  try {
    const order = await TransportOrder.findByPk(req.params.id, {
      include: [
        { model: Vehicle, as: "vehicle" },
        { model: Driver, as: "driver" },
        { model: TripCost, as: "tripCost" },
      ],
    });

    if (!order) {
      return res.status(404).json({
        code: 404,
        message: "运输单不存在",
      });
    }

    const { arriveDate, actualMileage, expectedProfitRate } = req.body;

    const newArriveDate = arriveDate || moment().format("YYYY-MM-DD");
    const newMileage = actualMileage || order.mileage;

    await order.update({
      status: "completed",
      arriveDate: newArriveDate,
      mileage: newMileage,
    });

    let existingEstimate = null;
    if (order.tripCost && order.tripCost.estimatedTotalCost > 0) {
      existingEstimate = {
        estimated: {
          fuelCost: order.tripCost.estimatedFuelCost,
          driverSalary: order.tripCost.estimatedDriverSalary,
          tollCost: order.tripCost.estimatedTollCost,
          depreciationCost: order.tripCost.estimatedDepreciationCost,
          insuranceCost: order.tripCost.estimatedInsuranceCost,
          totalCost: order.tripCost.estimatedTotalCost,
          grossProfit: order.tripCost.estimatedGrossProfit,
          profitRate: order.tripCost.estimatedProfitRate,
          fuelPriceUsed: order.tripCost.estimatedFuelPrice,
        },
        breakEvenFreight: order.tripCost.breakEvenFreight,
        suggestedFreight: order.tripCost.suggestedFreight,
        isBelowBreakEven: order.tripCost.isBelowBreakEven,
      };
    } else {
      existingEstimate = await estimateTripCost({
        vehicleId: order.vehicleId,
        driverId: order.driverId,
        mileage: order.mileage,
        cargoWeight: order.cargoWeight,
        freight: order.freight,
        departDate: order.departDate,
        arriveDate: order.arriveDate,
        expectedProfitRate,
      });
    }

    const costData = await calculateTripCost(
      order,
      order.vehicle,
      order.driver,
      null,
      existingEstimate,
    );

    let tripCost = await TripCost.findOne({ where: { orderId: order.id } });
    if (tripCost) {
      await tripCost.update(costData);
    } else {
      costData.orderId = order.id;
      tripCost = await TripCost.create(costData);
    }

    const result = await TransportOrder.findByPk(order.id, {
      include: [
        { model: Vehicle, as: "vehicle" },
        { model: Driver, as: "driver" },
        { model: TripCost, as: "tripCost" },
      ],
    });

    res.json({
      code: 200,
      message: "订单完成，成本已核算",
      data: result,
    });
  } catch (error) {
    res.status(500).json({
      code: 500,
      message: error.message,
    });
  }
};

exports.recalculateCost = async (req, res) => {
  try {
    const order = await TransportOrder.findByPk(req.params.id, {
      include: [
        { model: Vehicle, as: "vehicle" },
        { model: Driver, as: "driver" },
        { model: TripCost, as: "tripCost" },
      ],
    });

    if (!order) {
      return res.status(404).json({
        code: 404,
        message: "运输单不存在",
      });
    }

    const { expectedProfitRate } = req.body;

    let existingEstimate = null;
    if (order.tripCost && order.tripCost.estimatedTotalCost > 0) {
      existingEstimate = {
        estimated: {
          fuelCost: order.tripCost.estimatedFuelCost,
          driverSalary: order.tripCost.estimatedDriverSalary,
          tollCost: order.tripCost.estimatedTollCost,
          depreciationCost: order.tripCost.estimatedDepreciationCost,
          insuranceCost: order.tripCost.estimatedInsuranceCost,
          totalCost: order.tripCost.estimatedTotalCost,
          grossProfit: order.tripCost.estimatedGrossProfit,
          profitRate: order.tripCost.estimatedProfitRate,
          fuelPriceUsed: order.tripCost.estimatedFuelPrice,
        },
        breakEvenFreight: order.tripCost.breakEvenFreight,
        suggestedFreight: order.tripCost.suggestedFreight,
        isBelowBreakEven: order.tripCost.isBelowBreakEven,
      };
    } else {
      existingEstimate = await estimateTripCost({
        vehicleId: order.vehicleId,
        driverId: order.driverId,
        mileage: order.mileage,
        cargoWeight: order.cargoWeight,
        freight: order.freight,
        departDate: order.departDate,
        arriveDate: order.arriveDate,
        expectedProfitRate,
      });
    }

    const costData = await calculateTripCost(
      order,
      order.vehicle,
      order.driver,
      null,
      existingEstimate,
    );

    let tripCost = await TripCost.findOne({ where: { orderId: order.id } });
    if (tripCost) {
      await tripCost.update(costData);
    } else {
      costData.orderId = order.id;
      tripCost = await TripCost.create(costData);
    }

    const result = await TransportOrder.findByPk(order.id, {
      include: [
        { model: Vehicle, as: "vehicle" },
        { model: Driver, as: "driver" },
        { model: TripCost, as: "tripCost" },
      ],
    });

    res.json({
      code: 200,
      message: "成本重算成功",
      data: result,
    });
  } catch (error) {
    res.status(500).json({
      code: 500,
      message: error.message,
    });
  }
};

exports.getLossOrders = async (req, res) => {
  try {
    const { month } = req.query;
    const where = { isLoss: true };

    const orderWhere = {};
    if (month) {
      orderWhere.departDate = {
        [Op.gte]: `${month}-01`,
        [Op.lte]: `${month}-31`,
      };
    }

    const lossOrders = await TripCost.findAll({
      where,
      include: [
        {
          model: TransportOrder,
          as: "order",
          where: orderWhere,
          include: [
            { model: Vehicle, as: "vehicle" },
            { model: Driver, as: "driver" },
          ],
        },
      ],
      order: [["grossProfit", "ASC"]],
    });

    res.json({
      code: 200,
      message: "success",
      data: lossOrders,
    });
  } catch (error) {
    res.status(500).json({
      code: 500,
      message: error.message,
    });
  }
};

exports.deleteOrder = async (req, res) => {
  try {
    const order = await TransportOrder.findByPk(req.params.id);
    if (!order) {
      return res.status(404).json({
        code: 404,
        message: "运输单不存在",
      });
    }

    await order.update({ status: "cancelled" });

    res.json({
      code: 200,
      message: "取消成功",
    });
  } catch (error) {
    res.status(500).json({
      code: 500,
      message: error.message,
    });
  }
};

exports.estimateCost = async (req, res) => {
  try {
    const {
      vehicleId,
      driverId,
      mileage,
      cargoWeight,
      freight,
      departDate,
      arriveDate,
      expectedProfitRate,
    } = req.body;

    if (!vehicleId || !driverId || !mileage || !cargoWeight || !departDate) {
      return res.status(400).json({
        code: 400,
        message: "车辆、司机、里程、货重、发车日期为必填项",
      });
    }

    const estimateResult = await estimateTripCost({
      vehicleId,
      driverId,
      mileage,
      cargoWeight,
      freight,
      departDate,
      arriveDate,
      expectedProfitRate,
    });

    res.json({
      code: 200,
      message: "预估成功",
      data: estimateResult,
    });
  } catch (error) {
    res.status(500).json({
      code: 500,
      message: error.message,
    });
  }
};
