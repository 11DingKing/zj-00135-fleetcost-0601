const sqlite3 = require("sqlite3").verbose();
const path = require("path");

const dbPath = path.join(__dirname, "database.sqlite");
const db = new sqlite3.Database(dbPath);

const columns = [
  { name: "estimatedFuelCost", def: "DECIMAL(12,2) NOT NULL DEFAULT 0" },
  { name: "estimatedDriverSalary", def: "DECIMAL(12,2) NOT NULL DEFAULT 0" },
  { name: "estimatedTollCost", def: "DECIMAL(12,2) NOT NULL DEFAULT 0" },
  { name: "estimatedDepreciationCost", def: "DECIMAL(12,2) NOT NULL DEFAULT 0" },
  { name: "estimatedInsuranceCost", def: "DECIMAL(12,2) NOT NULL DEFAULT 0" },
  { name: "estimatedTotalCost", def: "DECIMAL(12,2) NOT NULL DEFAULT 0" },
  { name: "estimatedGrossProfit", def: "DECIMAL(12,2) NOT NULL DEFAULT 0" },
  { name: "estimatedProfitRate", def: "DECIMAL(5,2) NOT NULL DEFAULT 0" },
  { name: "breakEvenFreight", def: "DECIMAL(12,2) NOT NULL DEFAULT 0" },
  { name: "suggestedFreight", def: "DECIMAL(12,2) NOT NULL DEFAULT 0" },
  { name: "isBelowBreakEven", def: "BOOLEAN NOT NULL DEFAULT 0" },
  { name: "profitDeviation", def: "DECIMAL(12,2) DEFAULT 0" },
  { name: "profitDeviationRate", def: "DECIMAL(8,2) DEFAULT 0" },
  { name: "estimatedFuelPrice", def: "DECIMAL(10,2)" },
];

function columnExists(colName) {
  return new Promise((resolve, reject) => {
    db.all("PRAGMA table_info(trip_costs)", (err, rows) => {
      if (err) reject(err);
      resolve(rows.some((r) => r.name === colName));
    });
  });
}

async function migrate() {
  console.log("开始数据库迁移...");

  for (const col of columns) {
    const exists = await columnExists(col.name);
    if (!exists) {
      await new Promise((resolve, reject) => {
        db.run(`ALTER TABLE trip_costs ADD COLUMN ${col.name} ${col.def}`, (err) => {
          if (err) {
            console.log(`添加列 ${col.name} 失败:`, err.message);
            reject(err);
          } else {
            console.log(`✓ 添加列 ${col.name} 成功`);
            resolve();
          }
        });
      });
    } else {
      console.log(`- 列 ${col.name} 已存在`);
    }
  }

  console.log("\n数据库迁移完成！");
  db.close();
}

migrate().catch((err) => {
  console.error("迁移失败:", err);
  db.close();
  process.exit(1);
});
