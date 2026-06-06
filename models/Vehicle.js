const { DataTypes } = require("sequelize");
const sequelize = require("../config/database");

const Vehicle = sequelize.define(
  "Vehicle",
  {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    plateNumber: {
      type: DataTypes.STRING(20),
      allowNull: false,
      unique: true,
      comment: "车牌号",
    },
    vehicleType: {
      type: DataTypes.STRING(50),
      allowNull: false,
      comment: "车型（如：4.2米厢货、6.8米高栏、9.6米平板等）",
    },
    fuelConsumption: {
      type: DataTypes.DECIMAL(5, 2),
      allowNull: false,
      comment: "油耗基准（升/百公里）",
    },
    monthlyInsurance: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
      defaultValue: 0,
      comment: "保险月摊销（元/月）",
    },
    monthlyDepreciation: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
      defaultValue: 0,
      comment: "折旧月摊销（元/月）",
    },
    status: {
      type: DataTypes.TINYINT,
      allowNull: false,
      defaultValue: 1,
      comment: "状态：1-正常，0-停用",
    },
  },
  {
    tableName: "vehicles",
    timestamps: true,
  }
);

module.exports = Vehicle;
