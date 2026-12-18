# 藤井事业所3号栋数字孪生 Phase I 数据契约与语义定义 (DATA_CONTRACT.md)

版本：2026-11-27 v1.0  
工程路径：`/Users/lichi/思谋/项目/日本东电智能工厂/dd_dt_tel_phaseI_gemini`

---

## 1. 数据来源链路与系统边界

数字孪生系统的真实生产数据流设计为：
```
[业务源系统 MES / Q-vics / 计划系统] 
       │ 
       ▼
[EDOS 统一数据集成与关联结果服务]
       │ (REST / JSON Snapshot)
       ▼
[数字孪生系统 DataProvider 适配器层]
       │
       ▼
[三维空间对象绑定 / KPI计算 / 诊断卡片展示]
```
- **系统边界**：数字孪生系统不直接与 MES、Q-vics、ERP 或 HR 建立直连，亦不回写任何业务数据。
- **当前状态**：当前采用 `mockDataProvider` 返回确定性且自洽的 Phase I 模拟数据快照，数据时点固定为 `2026-11-27T16:00:00+09:00` (JST)。未来对接 EDOS 时，只需替换 `DataProvider` 实现类，业务组件与数据契约保持完全不变。

---

## 2. 核心语义与口径防混淆规则

### 2.1 工期偏差 vs 人工工数偏差
- **K02 工期偏差 (Duration)**：按“日历耗时（小时）”计算。只统计已完结任务（`status === 'COMPLETED'`），公式为 `实际历时 - 计划历时`。进行中任务仅展示已过去时间，绝不计入偏差统计。
- **K03 工数偏差 (Labor Hours)**：按“人时（人日/人时）”计算。多人并行作业时工数累加，同人多任务去重，基准为计划人工工数。严禁将设备运转历时直接代替为人工工数。

### 2.2 缺料到货四阶段事实与停工解耦
- **四项独立事实**：
  1. `预计到货 (expectedArrival)`：供应商或调达给出的估算时间。
  2. `实际到货 (actualArrival)`：物资运抵工厂的时间。
  3. `现场到位 (fieldArrivalStatus)`：经受入、检验并配送上线（STAGED）。
  4. `恢复作业 (recovery)`：产线实际重新开始作业的时间。
- **约束**：到货时间到达不等于现场到位，现场到位亦不等于作业自动恢复。绝不允许依据预计到货时间自动将中断状态标记为恢复。

### 2.3 不具合时间线与历时计算
- **处理历时 (processingMinutes)**：仅当 `processingStartedAt` 与 `completedAt` 均存在时计算（`completedAt - processingStartedAt`）。
- **初动响应历时 (responseMinutes)**：`processingStartedAt - occurredAt`。
- **总历时 (totalDurationMinutes)**：`closedAt - occurredAt`。
- **约束**：若只有发生时点与关闭时点，严禁将事件总历时冒充为处理历时。

### 2.4 K13b 技能画像诊断与免责声明
- **判定等级**：
  - `MEETS_REQUIREMENTS`（满足要求）：该任务所有必需技能项实有等级 >= 任务要求等级，且所有法定资格证书均持有且未过期。
  - `GAP_DETECTED`（存在差距）：存在任一技能项等级不足、任一法定证书未取得或已过期。
  - `DATA_PENDING`（待补数据）：作业人员技能档案缺失（如临时调配人员或派遣员工尚未录入系统）。
- **约束**：
  - 严禁产生综合匹配率百分比（如“92%”）。
  - 严禁输出绩效考核评分或人员能力排名。
  - 待补数据人员不判定为不合格。

---

## 3. IndustryGPT 接口协议契约

IndustryGPT 仅作为规则化诊断的文本解读扩展点，接口契约定义如下：

```typescript
export interface AnalysisRequest {
  objectId: string;     // 对象ID（工位号、任务号、工号）
  scope: string;        // 关联范围
  targetKpi: 'K01' | 'K02' | 'K03' | 'K04' | 'K06' | 'K08' | 'K09' | 'K13b';
  lang: 'zh-CN' | 'ja-JP';
}

export interface AnalysisResponse {
  summary: string;           // 确定性生成的解读文本
  evidenceIds: string[];     // 证据对象ID列表，确保可追溯
  ruleVersion: string;       // 规则版本号（如 'DEMO_RULES_v1.0'）
  isDemoExplanation: boolean;// 必须标明为演示解读
  timestamp: string;         // 生成时间点
}
```
大模型不自行捏造数值，所有解读严格以系统传入的核验后数值与逐项比对事实为基础。
