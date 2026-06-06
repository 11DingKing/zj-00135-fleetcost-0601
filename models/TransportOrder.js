const { DataTypes } = require("sequelize");
const sequelize = require("../config/database");
const Vehicle = require("./Vehicle");
const Driver = require("./Driver");

const TransportOrder = sequelize.define(
  "TransportOrder",
  {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    orderNo: {
      type: DataTypes.STRING(50),
      allowNull: false,
      unique: true,
      comment: "运输单号",
    },
    vehicleId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: Vehicle,
        key: "id",
      },
      comment: "车辆ID",
    },
    driverId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: Driver,
        key: "id",
      },
      comment: "司机ID",
    },
    startPoint: {
      type: DataTypes.STRING(100),
      allowNull: false,
      comment: "起点",
    },
    endPoint: {
      type: DataTypes.STRING(100),
      allowNull: false,
      comment: "终点",
    },
    route: {
      type: DataTypes.STRING(200),
      allowNull: false,
      comment: "线路（起点-终点）",
    },
    mileage: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
      comment: "运输里程（公里）",
    },
    cargoWeight: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
      comment: "货物重量（吨）",
    },
    freight: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      comment: "运费（元）",
    },
    departDate: {
      type: DataTypes.DATEONLY,
      allowNull: false,
      comment: "发车日期",
    },
    arriveDate: {
      type: DataTypes.DATEONLY,
      comment: "到达日期",
    },
    status: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: "running",
      comment: "状态：running-在跑，completed-已完成，cancelled-取消",
    },
    remarks: {
      type: DataTypes.TEXT,
      comment: "备注",
    },
  },
  {
    tableName: "transport_orders",
    timestamps: true,
  }
);

TransportOrder.belongsTo(Vehicle, { foreignKey: "vehicleId", as: "vehicle" });
TransportOrder.belongsTo(Driver, { foreignKey: "driverId", as: "driver" });

module.exports = TransportOrder;
