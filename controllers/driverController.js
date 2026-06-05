const Driver = require('../models/Driver');
const { Op } = require('sequelize');

exports.getAllDrivers = async (req, res) => {
  try {
    const { status, keyword } = req.query;
    const where = {};
    
    if (status !== undefined) {
      where.status = status;
    }
    
    if (keyword) {
      where[Op.or] = [
        { name: { [Op.like]: `%${keyword}%` } },
        { phone: { [Op.like]: `%${keyword}%` } }
      ];
    }
    
    const drivers = await Driver.findAll({
      where,
      order: [['id', 'DESC']]
    });
    
    res.json({
      code: 200,
      message: 'success',
      data: drivers
    });
  } catch (error) {
    res.status(500).json({
      code: 500,
      message: error.message
    });
  }
};

exports.getDriverById = async (req, res) => {
  try {
    const driver = await Driver.findByPk(req.params.id);
    if (!driver) {
      return res.status(404).json({
        code: 404,
        message: '司机不存在'
      });
    }
    
    res.json({
      code: 200,
      message: 'success',
      data: driver
    });
  } catch (error) {
    res.status(500).json({
      code: 500,
      message: error.message
    });
  }
};

exports.createDriver = async (req, res) => {
  try {
    const { name, phone, salaryType, salaryRate } = req.body;
    
    if (!name || !salaryType || !salaryRate) {
      return res.status(400).json({
        code: 400,
        message: '姓名、计薪方式、计薪单价为必填项'
      });
    }
    
    if (!['mileage', 'trip'].includes(salaryType)) {
      return res.status(400).json({
        code: 400,
        message: '计薪方式只能是 mileage（按里程）或 trip（按趟数）'
      });
    }
    
    const driver = await Driver.create({
      name,
      phone: phone || '',
      salaryType,
      salaryRate,
      status: 1
    });
    
    res.json({
      code: 200,
      message: '创建成功',
      data: driver
    });
  } catch (error) {
    res.status(500).json({
      code: 500,
      message: error.message
    });
  }
};

exports.updateDriver = async (req, res) => {
  try {
    const driver = await Driver.findByPk(req.params.id);
    if (!driver) {
      return res.status(404).json({
        code: 404,
        message: '司机不存在'
      });
    }
    
    const { name, phone, salaryType, salaryRate, status } = req.body;
    
    if (salaryType && !['mileage', 'trip'].includes(salaryType)) {
      return res.status(400).json({
        code: 400,
        message: '计薪方式只能是 mileage（按里程）或 trip（按趟数）'
      });
    }
    
    await driver.update({
      name: name || driver.name,
      phone: phone !== undefined ? phone : driver.phone,
      salaryType: salaryType || driver.salaryType,
      salaryRate: salaryRate || driver.salaryRate,
      status: status !== undefined ? status : driver.status
    });
    
    res.json({
      code: 200,
      message: '更新成功',
      data: driver
    });
  } catch (error) {
    res.status(500).json({
      code: 500,
      message: error.message
    });
  }
};

exports.deleteDriver = async (req, res) => {
  try {
    const driver = await Driver.findByPk(req.params.id);
    if (!driver) {
      return res.status(404).json({
        code: 404,
        message: '司机不存在'
      });
    }
    
    await driver.update({ status: 0 });
    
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
