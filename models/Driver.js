const { DataTypes } = require("sequelize");
const sequelize = require("../config/database");

const Driver = sequelize.define(
  "Driver",
  {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    name: {
      type: DataTypes.STRING(50),
      allowNull: false,
      comment: "司机姓名",
    },
    phone: {
      type: DataTypes.STRING(20),
      comment: "联系电话",
    },
    salaryType: {
      type: DataTypes.STRING(20),
      allowNull: false,
      comment: "计薪方式：mileage-按里程，trip-按趟数",
    },
    salaryRate: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
      comment: "计薪单价（元/公里 或 元/趟）",
    },
    status: {
      type: DataTypes.TINYINT,
      allowNull: false,
      defaultValue: 1,
      comment: "状态：1-在职，0-离职",
    },
  },
  {
    tableName: "drivers",
    timestamps: true,
  }
);

module.exports = Driver;
