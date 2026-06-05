const Vehicle = require('../models/Vehicle');
const { Op } = require('sequelize');

exports.getAllVehicles = async (req, res) => {
  try {
    const { status, keyword } = req.query;
    const where = {};
    
    if (status !== undefined) {
      where.status = status;
    }
    
    if (keyword) {
      where[Op.or] = [
        { plateNumber: { [Op.like]: `%${keyword}%` } },
        { vehicleType: { [Op.like]: `%${keyword}%` } }
      ];
    }
    
    const vehicles = await Vehicle.findAll({
      where,
      order: [['id', 'DESC']]
    });
    
    res.json({
      code: 200,
      message: 'success',
      data: vehicles
    });
  } catch (error) {
    res.status(500).json({
      code: 500,
      message: error.message
    });
  }
};

exports.getVehicleById = async (req, res) => {
  try {
    const vehicle = await Vehicle.findByPk(req.params.id);
    if (!vehicle) {
      return res.status(404).json({
        code: 404,
        message: '车辆不存在'
      });
    }
    
    res.json({
      code: 200,
      message: 'success',
      data: vehicle
    });
  } catch (error) {
    res.status(500).json({
      code: 500,
      message: error.message
    });
  }
};

exports.createVehicle = async (req, res) => {
  try {
    const { plateNumber, vehicleType, fuelConsumption, monthlyInsurance, monthlyDepreciation } = req.body;
    
    if (!plateNumber || !vehicleType || !fuelConsumption) {
      return res.status(400).json({
        code: 400,
        message: '车牌号、车型、油耗基准为必填项'
      });
    }
    
    const existing = await Vehicle.findOne({ where: { plateNumber } });
    if (existing) {
      return res.status(400).json({
        code: 400,
        message: '该车牌号已存在'
      });
    }
    
    const vehicle = await Vehicle.create({
      plateNumber,
      vehicleType,
      fuelConsumption,
      monthlyInsurance: monthlyInsurance || 0,
      monthlyDepreciation: monthlyDepreciation || 0,
      status: 1
    });
    
    res.json({
      code: 200,
      message: '创建成功',
      data: vehicle
    });
  } catch (error) {
    res.status(500).json({
      code: 500,
      message: error.message
    });
  }
};

exports.updateVehicle = async (req, res) => {
  try {
    const vehicle = await Vehicle.findByPk(req.params.id);
    if (!vehicle) {
      return res.status(404).json({
        code: 404,
        message: '车辆不存在'
      });
    }
    
    const { plateNumber, vehicleType, fuelConsumption, monthlyInsurance, monthlyDepreciation, status } = req.body;
    
    if (plateNumber && plateNumber !== vehicle.plateNumber) {
      const existing = await Vehicle.findOne({ where: { plateNumber } });
      if (existing) {
        return res.status(400).json({
          code: 400,
          message: '该车牌号已存在'
        });
      }
    }
    
    await vehicle.update({
      plateNumber: plateNumber || vehicle.plateNumber,
      vehicleType: vehicleType || vehicle.vehicleType,
      fuelConsumption: fuelConsumption || vehicle.fuelConsumption,
      monthlyInsurance: monthlyInsurance !== undefined ? monthlyInsurance : vehicle.monthlyInsurance,
      monthlyDepreciation: monthlyDepreciation !== undefined ? monthlyDepreciation : vehicle.monthlyDepreciation,
      status: status !== undefined ? status : vehicle.status
    });
    
    res.json({
      code: 200,
      message: '更新成功',
      data: vehicle
    });
  } catch (error) {
    res.status(500).json({
      code: 500,
      message: error.message
    });
  }
};

exports.deleteVehicle = async (req, res) => {
  try {
    const vehicle = await Vehicle.findByPk(req.params.id);
    if (!vehicle) {
      return res.status(404).json({
        code: 404,
        message: '车辆不存在'
      });
    }
    
    await vehicle.update({ status: 0 });
    
    res.json({
      code: 200,
      message: '停用成功'
    });
  } catch (error) {
    res.status(500).json({
      code: 500,
      message: error.message
    });
  }
};
