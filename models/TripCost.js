const { DataTypes } = require("sequelize");
const sequelize = require("../config/database");
const TransportOrder = require("./TransportOrder");

const TripCost = sequelize.define(
  "TripCost",
  {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    orderId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      unique: true,
      references: {
        model: TransportOrder,
        key: "id",
      },
      comment: "运输单ID",
    },
    fuelCost: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0,
      comment: "燃油费",
    },
    driverSalary: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0,
      comment: "司机工资",
    },
    tollCost: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0,
      comment: "过路费",
    },
    depreciationCost: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0,
      comment: "车辆折旧摊销",
    },
    insuranceCost: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0,
      comment: "保险摊销",
    },
    otherCost: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0,
      comment: "其他费用",
    },
    totalCost: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0,
      comment: "总成本",
    },
    grossProfit: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0,
      comment: "毛利（运费-总成本）",
    },
    profitRate: {
      type: DataTypes.DECIMAL(5, 2),
      allowNull: false,
      defaultValue: 0,
      comment: "毛利率（%）",
    },
    costPerKm: {
      type: DataTypes.DECIMAL(10, 4),
      allowNull: false,
      defaultValue: 0,
      comment: "单公里成本（元/公里）",
    },
    isLoss: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
      comment: "是否亏本",
    },
    fuelPriceUsed: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
      comment: "核算时使用的燃油单价",
    },
    costMonth: {
      type: DataTypes.STRING(7),
      allowNull: false,
      comment: "成本核算月份（YYYY-MM）",
    },
    estimatedFuelCost: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0,
      comment: "预估燃油费",
    },
    estimatedDriverSalary: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0,
      comment: "预估司机工资",
    },
    estimatedTollCost: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0,
      comment: "预估过路费",
    },
    estimatedDepreciationCost: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0,
      comment: "预估车辆折旧摊销",
    },
    estimatedInsuranceCost: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0,
      comment: "预估保险摊销",
    },
    estimatedTotalCost: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0,
      comment: "预估总成本",
    },
    estimatedGrossProfit: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0,
      comment: "预估毛利（运费-预估总成本）",
    },
    estimatedProfitRate: {
      type: DataTypes.DECIMAL(5, 2),
      allowNull: false,
      defaultValue: 0,
      comment: "预估毛利率（%）",
    },
    breakEvenFreight: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0,
      comment: "保本运费（即预估总成本）",
    },
    suggestedFreight: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0,
      comment: "建议报价（保本运费+期望利润）",
    },
    isBelowBreakEven: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
      comment: "运费是否低于保本线",
    },
    profitDeviation: {
      type: DataTypes.DECIMAL(12, 2),
      defaultValue: 0,
      comment: "毛利偏差（实际毛利-预估毛利）",
    },
    profitDeviationRate: {
      type: DataTypes.DECIMAL(8, 2),
      defaultValue: 0,
      comment: "毛利偏差率（%）",
    },
    estimatedFuelPrice: {
      type: DataTypes.DECIMAL(10, 2),
      comment: "预估时使用的燃油单价",
    },
  },
  {
    tableName: "trip_costs",
    timestamps: true,
  },
);

TripCost.belongsTo(TransportOrder, { foreignKey: "orderId", as: "order" });
TransportOrder.hasOne(TripCost, { foreignKey: "orderId", as: "tripCost" });

module.exports = TripCost;
