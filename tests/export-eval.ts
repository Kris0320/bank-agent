// 把测试用例和每一版的运行结果导出给网页「测试评估」页用
// 用法：npx tsx tests/export-eval.ts（改了 run.ts 或多了一次运行记录后重跑）
import { readFileSync, writeFileSync } from "node:fs";

const dir = new URL(".", import.meta.url).pathname;
const read = (f: string) => readFileSync(dir + f, "utf8");

// 每一版对应的运行记录文件
const RUNS = [
  { key: "v1", file: "v1-run.md" },
  { key: "v2", file: "v2-run.md" },
  { key: "v3", file: "v3-run.md" },
  { key: "v4", file: "v4-run.md" },
  { key: "v5", file: "v5-run.md" },
  { key: "v5b", file: "v5b-run.md" },
];

// 用例：问题来自 run.ts，11–15 是工单程序测试，没有提问，用操作说明
const src = read("run.ts");
const cases: { id: number; name: string; action: string; questions: string[] }[] = [];
for (const m of src.matchAll(/id: (\d+),\s*name: "([^"]+)",\s*action: "([^"]+)",\s*questions: \[([\s\S]*?)\],/g)) {
  const questions = [...m[4].matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((q) => JSON.parse(`"${q[1]}"`));
  cases.push({ id: +m[1], name: m[2], action: m[3], questions });
}
const TICKET_OPS: Record<number, string> = {
  11: "用户点「不提交」",
  12: "连点两次「确认提交」，银行回应成功",
  13: "跳过网页直接发请求，没有确认码",
  14: "点「确认提交」，没有回应；核实后发现银行没收到",
  15: "点「确认提交」，没有回应；核实 3 次都查不到",
};

type Result = { status: "pass" | "fail" | "error"; reason?: string; seconds?: number; cost?: number; answer?: string };

const runs = RUNS.map(({ key, file }) => {
  const text = read(file);
  const head = text.match(/(\d{4})\/(\d{2})\/(\d{2}) [\d:]+ · 共 (\d+) 条：通过 (\d+)，没通过 (\d+)，没跑成 (\d+)。用时 ([\d.]+) 秒，费用 \$([\d.]+)/)!;
  const results: Record<number, Result> = {};
  for (const row of text.matchAll(/^\| (\d+) \| ([^|]+) \| ([^|]+) \| ([^|]+) \| ([^|]+) \|$/gm)) {
    const [, id, , , result, timing] = row;
    const r = result.trim();
    const t = timing.match(/([\d.]+) 秒，\$([\d.]+)/);
    results[+id] = {
      status: r.startsWith("✅") ? "pass" : r.startsWith("❌") ? "fail" : "error",
      reason: r.replace(/^(✅|❌|⚠️)\s*/, "").replace(/^没通过：/, "") || undefined,
      seconds: t ? +t[1] : undefined,
      cost: t ? +t[2] : undefined,
    };
  }
  // 回答：「### 7 · 名字（…）」到下一个标题之间
  const answers = text.split(/^### /m).slice(1);
  for (const block of answers) {
    const id = +block.match(/^(\d+) ·/)![1];
    const body = block.replace(/^.*\n/, "").trim();
    if (results[id]) results[id].answer = body;
  }
  return {
    key,
    date: `${head[1]}-${head[2]}-${head[3]}`,
    total: +head[4],
    pass: +head[5],
    fail: +head[6],
    error: +head[7],
    seconds: +head[8],
    cost: +head[9],
    results,
  };
});

const out = {
  cases: [
    ...cases,
    ...Object.entries(TICKET_OPS).map(([id, op]) => ({ id: +id, name: "", action: "–", questions: [], operation: op })),
  ]
    .map((c) => {
      // 名字以最近一次运行为准（工单测试的名字只在运行记录里）
      const latest = [...runs].reverse().find((r) => r.results[c.id]);
      const row = readFileSync(dir + RUNS.find((x) => x.key === latest?.key)!.file, "utf8").match(
        new RegExp(`^\\| ${c.id} \\| ([^|]+) \\|`, "m"),
      );
      return { ...c, name: c.name || row?.[1].trim() || "" };
    })
    .sort((a, b) => a.id - b.id),
  runs,
};

writeFileSync(new URL("../web/lib/eval-runs.json", import.meta.url), JSON.stringify(out, null, 1) + "\n");
console.log(`用例 ${out.cases.length} 条，运行 ${runs.length} 次：${runs.map((r) => `${r.key} ${r.pass}/${r.total}`).join("，")}`);
