# 藤井事业所3号栋数字孪生 Phase I 范围与白名单对照表 (SCOPE.md)

版本：2026-11-27 v1.0  
工程路径：`/Users/lichi/思谋/项目/日本东电智能工厂/dd_dt_tel_phaseI_gemini`  
适用约束：严格遵守 Phase I 范围白名单，禁止混入任何 Phase II、备用指标或未授权功能。

---

## 1. 业务页面与组件映射

| 页面编码 | 页面入口名称 (中/日) | 主要职责与组件构成 | 对应数据ID |
|---|---|---|---|
| **P01** | 登录页 / ログイン | 演示身份验证、官方TEL Logo展示、双语切换、路由拦截 | D15, AuthProvider |
| **P02** | 三维总览 / 3D概要 | 主工作台，Canvas 3D沙盘、区域工位树、浮动标牌、底部联动图表、5标签工位抽屉 | D01, D02, D05, D06, D13, D14 |
| **P03** | KPI分析 / KPI分析 | 核心8项KPI确定性核验图表看板（K01, K02, K03, K04, K06, K08, K09, K13b） | D02, D03, D04, D05, D06, D07, D14 |
| **P04** | 异常清单 / 異常一覧 | 跨MES/Q-vics统一去重事件表、3D空间定位跳转、L3缺料/不具合明细弹窗 | D07, D08, D09, D10 |

---

## 2. 唯一允许的KPI白名单实现对照

| KPI ID | KPI 名称 (中/日) | 计算规则与口径 | 实现模块 | 状态 |
|---|---|---|---|---|
| **K01** | 作业进度 / 作業進捗 | 已完成有效任务数 ÷ 同范围有效应执行任务数（取消任务排除） | `src/metrics/calculations.ts::calculateK01` | ✅ 纳入实现 |
| **K02** | 工期偏差 / 所要時間差異 | 已完结任务：实际历时 - 计划历时；进行中任务列出已耗历时，不混入最终统计 | `src/metrics/calculations.ts::calculateK02` | ✅ 纳入实现 |
| **K03** | 工数偏差 / 工数差異 | 实际有效人工工数之和 - 计划/标准人工工数基准（单位：人时） | `src/metrics/calculations.ts::calculateK03` | ✅ 纳入实现 |
| **K04** | 作业区稼动率 / 作業エリア稼働率 | 资源有效活动时间区间并集 ÷ 标准可用时间（多资源时间累加相除，不平均百分比） | `src/metrics/calculations.ts::calculateK04` | ✅ 纳入实现 |
| **K06** | 作业中断与等待 / 作業中断・待機 | 去重有效停止等待事件数与去重累计时长；持续中注明未恢复 | `src/metrics/calculations.ts::calculateK06` | ✅ 纳入实现 |
| **K08** | 异常件数 / 異常件数 | 跨MES与Q-vics统一异常ID去重计数 | `src/metrics/calculations.ts::calculateK08` | ✅ 纳入实现 |
| **K09** | 异常处理历时 / 異常対応所要時間 | 处理历时（完成-开始处理）、响应历时、总历时三者独立不混淆 | `src/metrics/calculations.ts::calculateK09ForDefect` | ✅ 纳入实现 |
| **K13b** | 个人技能画像与匹配诊断 / 個人スキル・適合診断 | 逐项比对技能等级与资格证书（满足要求/存在差距/待补数据，无总评分与排名） | `src/metrics/calculations.ts::diagnoseWorkerForTask` | ✅ 纳入实现 |

---

## 3. D01 - D15 数据模型实现对照

| 数据ID | 业务对象与字段集 | 工程对应定义 |
|---|---|---|
| **D01** | 空间层级、区域、Booth坐标、几何尺寸与工序映射 | `src/domain/types.ts::ZoneInfo`, `BoothSpatial` |
| **D02** | 生产任务、订单、产品型号、计划与实际起止、状态 | `src/domain/types.ts::ProductionTask` |
| **D03** | 实际作业记录、工时（人时）、主辅角色 | `src/domain/types.ts::LaborRecord` |
| **D04** | 计划与标准人工工数基准（人时） | `src/domain/types.ts::LaborBenchmark` |
| **D05** | 资源稼动与活动区间（[startMin, endMin]） | `src/domain/types.ts::ResourceActivity` |
| **D06** | 停止等待事件、起止时间、停工原因、持续中标记 | `src/domain/types.ts::InterruptionEvent` |
| **D07** | 统一异常索引、源系统ID映射（MES / Q-vics） | `src/domain/types.ts::UnifiedIncident` |
| **D08** | Q-vics 不具合现象、原因、处理内容、时间线里程碑 | `src/domain/types.ts::DefectDetail` |
| **D09** | 缺料事件事实、品目、数量、需用日 | `src/domain/types.ts::ShortageDetail` |
| **D10** | 缺料到货进展（预计、实际、现场到位、下游任务） | `src/domain/types.ts::ShortageDetail` |
| **D11** | 人员技能档案、等级、评价日、资格证书与有效期 | `src/domain/types.ts::WorkerProfile` |
| **D12** | 任务技能基准要求、最低等级、必需资格 | `src/domain/types.ts::TaskSkillRequirement` |
| **D13** | 人员—任务—工位分配关系与生效时段 | `src/domain/types.ts::TaskAssignment` |
| **D14** | KPI计算结果、技能比对诊断结果 | `src/domain/types.ts::WorkerDiagnosisResult` |
| **D15** | 系统时点快照、元数据与权限包装契约 | `src/domain/types.ts::DataSnapshot` |

---

## 4. 明确禁止项排除清单（已彻底排除，绝无代码或占位入口）

- ❌ 热力图、四象限联动、自动排程、自动派工、人员自动调配。
- ❌ AI预测、自动根因分析、未来缺料推演、自动推算下游延误时间。
- ❌ WES/WCS控制、AGV指令、仓储操作、库存全量管理、采购、回写MES/Q-vics。
- ❌ 设备OEE、良品率、首检通过率、不适合发生率、缺料率、产量达成、人效排名、团队负荷率。
- ❌ 汇总技能匹配率百分比、人员绩效打分、工时反推技能等级。
- ❌ 轨迹回放、实时人员定位追踪、安全碰撞、能耗碳排仪表。
- ❌ 账号注册、找回密码、角色权限配置、组织后台管理。
- ❌ 全站聊天机器人、任意问答入口、Agent编排、向量知识库。
- ❌ 任何“二期待开放”占位菜单或无来源假指标。
