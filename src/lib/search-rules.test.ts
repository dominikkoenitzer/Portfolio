/**
 * The matcher's rules on made-up records, so they run without the real index.
 */
import { describe, expect, it } from "vitest";

import { type SearchRecord, searchRecords } from "./search";

const record = (
  id: string,
  title: string,
  context: string,
  keywords: string[] = [],
): SearchRecord => ({
  id,
  kind: "project",
  title,
  context,
  href: `/projects/${id}`,
  keywords,
});

const ids = (records: SearchRecord[], query: string) =>
  searchRecords(records, query).map((hit) => hit.record.id);

describe("Chinese typed against Latin letters without a blank", () => {
  const service = (id: string, title: string, context: string): SearchRecord => ({
    ...record(id, title, context),
    kind: "service",
  });
  const records = [
    service("web", "网站开发", "用 React 和 TypeScript 构建快速的网站"),
    service("seo", "SEO 优化", "让搜索引擎找到你的网站"),
    service("app", "移动应用", "为 iOS 和 Android 开发应用"),
    service("cpp", "C++ 与 C#", "桌面软件开发"),
  ];

  it.each([
    ["react网站", "web"],
    ["网站react", "web"],
    ["ios应用", "app"],
    ["应用ios", "app"],
    ["优化seo", "seo"],
    ["typescript网站开发", "web"],
    ["c++开发", "cpp"],
    ["c#开发", "cpp"],
  ])("%s finds what the same words with a blank find", (query, id) => {
    expect(ids(records, query)[0]).toBe(id);
  });

  it("keeps a Chinese compound in one piece", () => {
    expect(ids(records, "网站开发")[0]).toBe("web");
  });

  it("keeps digits inside Chinese together", () => {
    const dated = [
      service("other", "2024 发布", "年度更新"),
      service("exact", "大事记", "2024年 的项目"),
      service("scatter", "步骤说明", "第一版 支持 3 种语言"),
      service("step", "流程", "第3步 交付"),
    ];
    expect(ids(dated, "2024年")).toEqual(["exact"]);
    expect(ids(dated, "第3步")).toEqual(["step"]);
  });
});
