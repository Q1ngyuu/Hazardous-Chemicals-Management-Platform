import { describe, expect, it } from "vitest";

import {
  formatDailyNumber,
  getNextDailySequence,
  getShanghaiDateStamp,
} from "@/lib/domain/numbering";

describe("上海自然日编号日期段", () => {
  it("UTC 16:00 起进入上海次日", () => {
    expect(
      getShanghaiDateStamp(new Date("2026-12-31T15:59:59.000Z")),
    ).toBe("20261231");
    expect(
      getShanghaiDateStamp(new Date("2026-12-31T16:00:00.000Z")),
    ).toBe("20270101");
  });

  it("跨年时日期段正确进位", () => {
    expect(
      getShanghaiDateStamp(new Date("2026-12-31T16:00:00.000Z")),
    ).toBe("20270101");
  });
});

describe("当日编号序号", () => {
  it("按四位补零", () => {
    expect(formatDailyNumber("RQ-20261231-", 1)).toBe("RQ-20261231-0001");
    expect(formatDailyNumber("RQ-20261231-", 9999)).toBe(
      "RQ-20261231-9999",
    );
    expect(formatDailyNumber("WF-20261231-", 10000)).toBe(
      "WF-20261231-10000",
    );
  });

  it("取同前缀最大序号的下一个", () => {
    expect(
      getNextDailySequence(
        [
          "RQ-20261231-0001",
          "RQ-20261231-0003",
          "RQ-20261230-0099",
          "RQ-20261231-abc",
        ],
        "RQ-20261231-",
      ),
    ).toBe(4);
  });

  it("没有同前缀编号时从 1 开始", () => {
    expect(
      getNextDailySequence(["WF-20261230-0008"], "WF-20261231-"),
    ).toBe(1);
    expect(getNextDailySequence([], "RQ-20261231-")).toBe(1);
  });

  it("忽略前置零但保留数值大小", () => {
    expect(
      getNextDailySequence(
        ["RQ-20261231-0009", "RQ-20261231-0010"],
        "RQ-20261231-",
      ),
    ).toBe(11);
  });
});
