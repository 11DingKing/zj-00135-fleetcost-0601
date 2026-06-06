const CostPrice = require("../models/CostPrice");
const {
  recalculateAllRunningOrders,
  recalculateOrdersByCriteria,
} = require("../utils/costCalculator");
const moment = require("moment");

exports.getAllCostPrices = async (req, res) => {
  try {
    const costPrices = await CostPrice.findAll({
      order: [["month", "DESC"]],
    });

    res.json({
      code: 200,
      message: "success",
      data: costPrices,
    });
  } catch (error) {
    res.status(500).json({
      code: 500,
      message: error.message,
    });
  }
};

exports.getCostPriceByMonth = async (req, res) => {
  try {
    const { month } = req.params;

    if (!/^\d{4}-\d{2}$/.test(month)) {
      return res.status(400).json({
        code: 400,
        message: "月份格式不正确，应为 YYYY-MM",
      });
    }

    let costPrice = await CostPrice.findOne({ where: { month } });

    if (!costPrice) {
      const latest = await CostPrice.findOne({
        order: [["month", "DESC"]],
      });
      if (latest) {
        costPrice = {
          ...latest.toJSON(),
          month,
          note: "使用最近月份的成本单价",
        };
      }
    }

    if (!costPrice) {
      return res.status(404).json({
        code: 404,
        message: "未找到成本单价配置",
      });
    }

    res.json({
      code: 200,
      message: "success",
      data: costPrice,
    });
  } catch (error) {
    res.status(500).json({
      code: 500,
      message: error.message,
    });
  }
};

exports.createCostPrice = async (req, res) => {
  try {
    const { month, fuelPrice, laborPrice, tollRate } = req.body;

    if (!month || !fuelPrice) {
      return res.status(400).json({
        code: 400,
        message: "月份和燃油单价为必填项",
      });
    }

    if (!/^\d{4}-\d{2}$/.test(month)) {
      return res.status(400).json({
        code: 400,
        message: "月份格式不正确，应为 YYYY-MM",
      });
    }

    const existing = await CostPrice.findOne({ where: { month } });
    if (existing) {
      return res.status(400).json({
        code: 400,
        message: "该月份的成本单价已存在",
      });
    }

    const costPrice = await CostPrice.create({
      month,
      fuelPrice,
      laborPrice: laborPrice || 0,
      tollRate: tollRate || 0,
    });

    res.json({
      code: 200,
      message: "创建成功",
      data: costPrice,
    });
  } catch (error) {
    res.status(500).json({
      code: 500,
      message: error.message,
    });
  }
};

exports.updateCostPrice = async (req, res) => {
  try {
    const { month } = req.params;
    const {
      fuelPrice,
      laborPrice,
      tollRate,
      recalculateUnsettled = true,
      includeCompleted = true,
    } = req.body;

    if (!/^\d{4}-\d{2}$/.test(month)) {
      return res.status(400).json({
        code: 400,
        message: "月份格式不正确，应为 YYYY-MM",
      });
    }

    const costPrice = await CostPrice.findOne({ where: { month } });
    if (!costPrice) {
      return res.status(404).json({
        code: 404,
        message: "该月份的成本单价不存在",
      });
    }

    const oldFuelPrice = parseFloat(costPrice.fuelPrice);
    const oldTollRate = parseFloat(costPrice.tollRate);
    const newFuelPrice =
      fuelPrice !== undefined ? parseFloat(fuelPrice) : oldFuelPrice;
    const newTollRate =
      tollRate !== undefined ? parseFloat(tollRate) : oldTollRate;

    const fuelPriceChanged = newFuelPrice !== oldFuelPrice;
    const tollRateChanged = newTollRate !== oldTollRate;
    const costChanged = fuelPriceChanged || tollRateChanged;

    await costPrice.update({
      fuelPrice: fuelPrice !== undefined ? fuelPrice : costPrice.fuelPrice,
      laborPrice: laborPrice !== undefined ? laborPrice : costPrice.laborPrice,
      tollRate: tollRate !== undefined ? tollRate : costPrice.tollRate,
    });

    let recalculateResult = null;
    if (recalculateUnsettled && costChanged) {
      const costPriceOverrides = {};
      if (fuelPriceChanged) costPriceOverrides.fuelPrice = newFuelPrice;
      if (tollRateChanged) costPriceOverrides.tollRate = newTollRate;

      recalculateResult = await recalculateOrdersByCriteria({
        month,
        includeCompleted,
        costPriceOverrides,
      });
    }

    res.json({
      code: 200,
      message: "更新成功",
      data: {
        costPrice,
        costChanged,
        fuelPriceChanged,
        tollRateChanged,
        recalculatedOrders: recalculateResult ? recalculateResult.length : 0,
        recalculateDetails: recalculateResult,
      },
    });
  } catch (error) {
    res.status(500).json({
      code: 500,
      message: error.message,
    });
  }
};

exports.adjustFuelPrice = async (req, res) => {
  try {
    const {
      month,
      newFuelPrice,
      recalculateUnsettled = true,
      includeCompleted = true,
    } = req.body;

    if (!month || !newFuelPrice) {
      return res.status(400).json({
        code: 400,
        message: "月份和新燃油单价为必填项",
      });
    }

    if (!/^\d{4}-\d{2}$/.test(month)) {
      return res.status(400).json({
        code: 400,
        message: "月份格式不正确，应为 YYYY-MM",
      });
    }

    let costPrice = await CostPrice.findOne({ where: { month } });
    const oldFuelPrice = costPrice ? parseFloat(costPrice.fuelPrice) : null;

    if (costPrice) {
      await costPrice.update({ fuelPrice: newFuelPrice });
    } else {
      costPrice = await CostPrice.create({
        month,
        fuelPrice: newFuelPrice,
        laborPrice: 0,
        tollRate: 0,
      });
    }

    let recalculateResult = null;
    if (recalculateUnsettled) {
      recalculateResult = await recalculateOrdersByCriteria({
        month,
        includeCompleted,
        costPriceOverrides: { fuelPrice: parseFloat(newFuelPrice) },
      });
    }

    res.json({
      code: 200,
      message: "油价调整成功",
      data: {
        month,
        oldFuelPrice,
        newFuelPrice: parseFloat(newFuelPrice),
        priceChange: oldFuelPrice
          ? parseFloat(newFuelPrice) - oldFuelPrice
          : null,
        priceChangeRate: oldFuelPrice
          ? (
              ((parseFloat(newFuelPrice) - oldFuelPrice) / oldFuelPrice) *
              100
            ).toFixed(2) + "%"
          : null,
        includeCompleted,
        recalculatedOrders: recalculateResult ? recalculateResult.length : 0,
        recalculateDetails: recalculateResult,
      },
    });
  } catch (error) {
    res.status(500).json({
      code: 500,
      message: error.message,
    });
  }
};

exports.getFuelPriceTrend = async (req, res) => {
  try {
    const { months = 6 } = req.query;

    const costPrices = await CostPrice.findAll({
      order: [["month", "DESC"]],
      limit: parseInt(months),
    });

    const trend = costPrices.reverse().map((item, index, arr) => {
      const prev = index > 0 ? arr[index - 1] : null;
      const momChange = prev
        ? parseFloat(item.fuelPrice) - parseFloat(prev.fuelPrice)
        : 0;
      const momRate = prev
        ? ((parseFloat(item.fuelPrice) - parseFloat(prev.fuelPrice)) /
            parseFloat(prev.fuelPrice)) *
          100
        : 0;

      return {
        month: item.month,
        fuelPrice: parseFloat(item.fuelPrice),
        momChange: Math.round(momChange * 100) / 100,
        momRate: Math.round(momRate * 100) / 100,
      };
    });

    res.json({
      code: 200,
      message: "success",
      data: trend,
    });
  } catch (error) {
    res.status(500).json({
      code: 500,
      message: error.message,
    });
  }
};

exports.deleteCostPrice = async (req, res) => {
  try {
    const { month } = req.params;

    const costPrice = await CostPrice.findOne({ where: { month } });
    if (!costPrice) {
      return res.status(404).json({
        code: 404,
        message: "该月份的成本单价不存在",
      });
    }

    await costPrice.destroy();

    res.json({
      code: 200,
      message: "删除成功",
    });
  } catch (error) {
    res.status(500).json({
      code: 500,
      message: error.message,
    });
  }
};
