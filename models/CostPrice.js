const { DataTypes } = require("sequelize");
const sequelize = require("../config/database");

const CostPrice = sequelize.define(
  "CostPrice",
  {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    month: {
      type: DataTypes.STRING(7),
      allowNull: false,
      unique: true,
      comment: "月份（格式：YYYY-MM）",
    },
    fuelPrice: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
      comment: "燃油单价（元/升）",
    },
    laborPrice: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
      defaultValue: 0,
      comment: "人工单价（元/天，备用）",
    },
    tollRate: {
      type: DataTypes.DECIMAL(10, 4),
      allowNull: false,
      defaultValue: 0,
      comment: "过路费费率（元/公里）",
    },
  },
  {
    tableName: "cost_prices",
    timestamps: true,
  }
);

module.exports = CostPrice;
