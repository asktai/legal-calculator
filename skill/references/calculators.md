# 计算器清单与典型用法

> 本文件是**按需查阅**的参考，不是每次都要读的内容。
> 入口 [`SKILL.md`](../SKILL.md) 里的菜单表已列出全部 45 个计算器（编号 / 名称 / id / 用途），
> 需要**参数细节、示例命令、报告 JSON 格式**时再来读这里。
>
> - 只知道「有哪些计算器」→ 看 `SKILL.md` 的菜单表，够了。
> - 想知道「这个计算器要传哪些参数」→ 跑 `node scripts/cli.mjs <id> --help=full`（比读文档快且不会过期）。
> - 需要**批量报告**的 JSON 格式 → 看本文「汇总报告」一节。

---

## 计算器清单（45 个 / 7 大类）

### 1. 诉讼费用（12）

| id | 名称 | 说明 |
| --- | --- | --- |
| `civil-fee` | 财产案件受理费 | 按诉讼请求金额超额累进计算一、二审案件受理费 |
| `non-property-fee` | 非财产案件受理费 | 离婚、人格权、劳动争议等非财产案件的受理费标准 |
| `preservation-fee` | **财产保全费** | 向法院申请查封、扣押、冻结的保全申请费，按保全财产数额累进、5,000 元封顶（只算法院收费） |
| `preservation-guarantee-fee` | **财产保全担保费** | 法院要求担保时购买保全责任保险 / 银行保函的费用，或现金担保的资金占用成本（非法院收费） |
| `execution-fee` | 执行申请费 | 按执行金额计算申请强制执行应交费用（执行后由被执行人负担） |
| `application-fee` | 支付令及其他申请费 | 支付令、公示催告、撤销仲裁裁决等申请的收费标准 |
| `lawyer-fee` | 律师服务费 | 计件、按标的额比例、计时与风险代理四种计费方式测算 |
| `announcement-fee` | **公告费** | 送达、开庭、执行、破产、公示催告等公告的刊登费（按次 × 单价） |
| `notarization-fee` | **公证费** | 强制执行公证（0.3%）、继承赠与（累进）、合同公证（累进）、保全证据与文本相符（按件）、提存 |
| `expertise-fee` | **司法鉴定费** | 笔迹、医疗损害、工程造价、司法会计等，支持按件或按标的额计费，含鉴定人出庭费 |
| `valuation-fee` | **评估费** | 资产评估 / 房地产估价 / 土地估价按评估值累进计费，支持市场折扣与最低收费 |
| `litigation-total` | 诉讼成本总览 | 一次性汇总受理费、保全费与保全担保费、律师费与公告费、公证费、鉴定费、评估费等全部投入 |

### 2. 利息与违约金（7）

`lpr-interest` 民间借贷利息与上限 · `delay-interest` 迟延履行加倍利息 · `general-interest` 一般债务利息 · `contract-penalty` 违约金计算器 · `penalty-adjust` 违约金司法调整 · `loan-compliance` 借款利率合规体检 · `occupation-loss` 资金占用损失

### 3. 劳动争议（8）

`severance` 经济补偿金（N） · `illegal-termination` 违法解除赔偿金（2N） · `overtime-pay` 加班费 · `annual-leave-pay` 未休年休假工资 · `double-wage` 未签劳动合同二倍工资 · `work-injury` 工伤伤残赔偿 · `work-death` 工亡赔偿 · `non-compete` 竞业限制补偿金

### 4. 时效与期限（6）

`limitation-period` 诉讼时效届满日 · `period-calc` 法定期间推算 · `appeal-deadline` 上诉期/答辩期 · `execution-apply` 申请执行期间 · `retrial-deadline` 再审申请期限 · `arbitration-limitation` 劳动仲裁时效

### 5. 税务（5）

`stamp-duty` 合同印花税 · `personal-income-tax` 工资薪金个人所得税 · `labor-remuneration-tax` 劳务报酬所得税 · `penalty-tax` 违约金/赔偿金涉税 · `social-insurance` 社保公积金与用工成本

### 6. 差旅费用（3）

`travel-allowance` 差旅补贴标准 · `travel-reimburse` 差旅报销核算 · `travel-budget` 年度差旅预算

### 7. 法务成本（4）

`case-cost` 单案件法务成本 · `counsel-compare` 律师计费方案比选 · `dispute-decision` 争议解决方式对比 · `legal-dept-roi` 法务部门投入产出

---

## 典型用法

### 单项目测算

```bash
# 1000 万标的：法院收取的保全申请费（5,000 元封顶）
npx tsx scripts/cli.ts preservation-fee --amount=10000000
#  → 【保全申请费（法院）】 5,000.00 元（伍仟元整）

# 同上标的：保险公司保函费（非法院收费，单独测算）
npx tsx scripts/cli.ts preservation-guarantee-fee \
  --amount=10000000 --guarantee=insurance --guaranteeRate=2.5 --years=1 --minPremium=500
#  → 【保全保险费】 25,000.00 元（贰万伍仟元整）

# 100 万标的的一审受理费
npx tsx scripts/cli.ts civil-fee --amount=1000000
#  → 13,800.00 元

# 违约金：1000 万本金，日万分之五，逾期 545 天
npx tsx scripts/cli.ts contract-penalty \
  --principal=10000000 --dailyRate=5 --startDate=2025-01-01 --endDate=2026-06-30

# 破产公告连续刊登 3 次（单价留空自动采用参考价 1500 元/次 → 4500 元）
npx tsx scripts/cli.ts announcement-fee --annoType=bankruptcy --times=3

# 1 亿元债务的强制执行公证费（0.3% → 30 万元）
npx tsx scripts/cli.ts notarization-fee --notaryType=enforcement --amount=100000000

# 3000 万标的的工程造价鉴定，按 2% 计费 → 60 万元
npx tsx scripts/cli.ts expertise-fee --expType=engineering --method=byamount --amount=30000000 --rate=2

# 5000 万元房地产估价，按标准价 6 折
npx tsx scripts/cli.ts valuation-fee --valType=realestate --value=50000000 --discount=60
```

> 公告费与鉴定费的「单价」字段留空（填 0）时，会自动采用所选类型的行业参考价；有机构实际报价时直接填写即可覆盖。

### 汇总报告（支持项目档案）

报告 JSON 结构：

```json
{
  "title": "XX 项目法务测算报告",
  "subject": "XX 有限公司",
  "author": "法务部 张三",
  "date": "2026-09-23",
  "summary": "本报告汇总本项目各争议事项的测算结果，供决策与谈判参考。",
  "includeParams": true,
  "includeSteps": true,
  "includeBasis": true,
  "includeTips": true,
  "items": [
    {
      "calcId": "severance",
      "title": "李某经济补偿金测算",
      "date": "2026-08-31",
      "owner": "张三（法务经理）",
      "agent": "李四 律师",
      "parties": [
        { "name": "XX 有限公司", "role": "用人单位 / 被申请人", "side": "us" },
        { "name": "李某", "role": "劳动者 / 申请人", "side": "opposite" },
        { "name": "XX 劳务派遣公司", "role": "用工单位", "side": "third" }
      ],
      "note": "按协商解除口径测算，若认定违法解除则适用 2N。",
      "values": { "years": 8, "months": 6, "monthlyWage": 12000, "cap": true }
    }
  ]
}
```

字段说明：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `parties[].side` | `us` / `opposite` / `third` | 我方 / 对方 / 第三方，支持双方与多方 |
| `parties[].role` | 字符串 | 诉讼或合同地位，如 原告、被告、甲方、第三人 |
| `date` | `YYYY-MM-DD` | 事发日 / 签约日 / 测算基准日 |
| `owner` | 字符串 | 项目人（我方内部负责人） |
| `agent` | 字符串 | 代理人（承办律师 / 代理人） |
| `note` | 字符串 | 结论备注，会原样出现在报告正文中 |

导出：

```bash
npx tsx scripts/cli.ts --report report.json --format xlsx --out 汇报.xlsx  # Excel
npx tsx scripts/cli.ts --report report.json --format doc  --out 汇报.doc   # Word
npx tsx scripts/cli.ts --report report.json --format md                    # Markdown
npx tsx scripts/cli.ts --report report.json --format html --out 汇报.html  # HTML
npx tsx scripts/cli.ts --report report.json --format text                  # 纯文本（可直接粘贴到微信 / 钉钉 / 飞书）
```

网页端「汇总报告」页可直接勾选计算项目、调整顺序、编辑标题与备注，一键复制或导出上述全部格式，HTML 报告打印即得 PDF。导出文件名自动按「当事方主体简称_事项_费用类型_生成时间」四段式生成（与网页端一致），`items[].parties[]` 支持 `short` 简称字段用于命名，重名自动追加 -2 / -3。
