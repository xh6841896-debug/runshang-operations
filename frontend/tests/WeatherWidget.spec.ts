import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import WeatherWidget from "../src/components/workspace/WeatherWidget.vue";

const original = Object.getOwnPropertyDescriptor(navigator, "geolocation");
const locate = vi.fn(), fetchWeather = vi.fn();
const position = { coords: { latitude: 26.075653, longitude: 119.3063 } } as GeolocationPosition;

/** 位置只能来自系统授权；失败不查询固定城市，不落盘坐标，也不接受卸载后的迟到定位结果。 */
describe("系统定位天气", () => {
  beforeEach(() => {
    locate.mockReset(); fetchWeather.mockReset().mockResolvedValue({ ok: true, json: async () => ({ current: { temperature_2m: 24.6, weather_code: 2 } }) });
    Object.defineProperty(navigator, "geolocation", { configurable: true, value: { getCurrentPosition: locate } }); vi.stubGlobal("fetch", fetchWeather);
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); if (original) Object.defineProperty(navigator, "geolocation", original); else Reflect.deleteProperty(navigator, "geolocation"); });
  it("查询系统返回的位置并显示天气，只发送取整后的临时网格坐标", async () => {
    const storage = vi.spyOn(Storage.prototype, "setItem"); locate.mockImplementation((success: PositionCallback) => success(position));
    const wrapper = mount(WeatherWidget); await flushPromises();
    const [url, init] = fetchWeather.mock.calls[0]!; const params = new URL(String(url)).searchParams;
    expect(params.get("latitude")).toBe("26.08"); expect(params.get("longitude")).toBe("119.31"); expect(params.get("timezone")).toBe("auto");
    expect(init).toMatchObject({ credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store" });
    expect(wrapper.text()).toContain("25°"); expect(wrapper.text()).toContain("多云"); expect(wrapper.find("select").exists()).toBe(false); expect(storage).not.toHaveBeenCalled(); wrapper.unmount();
  });
  it("拒绝定位后不查询任意城市，点击重试可重新定位", async () => {
    locate.mockImplementationOnce((_success: PositionCallback, failure: PositionErrorCallback) => failure({ code: 1 } as GeolocationPositionError)).mockImplementationOnce((success: PositionCallback) => success(position));
    const wrapper = mount(WeatherWidget); await flushPromises(); expect(wrapper.text()).toContain("定位未获授权"); expect(fetchWeather).not.toHaveBeenCalled();
    await wrapper.get('[aria-label="重新定位"]').trigger("click"); await flushPromises(); expect(wrapper.text()).toContain("25°"); expect(locate).toHaveBeenCalledTimes(2); wrapper.unmount();
  });
  it("离开页面后迟到的定位回调不再发起天气请求", async () => {
    let finish!: PositionCallback; locate.mockImplementation((success: PositionCallback) => { finish = success; });
    const wrapper = mount(WeatherWidget); wrapper.unmount(); finish(position); await flushPromises(); expect(fetchWeather).not.toHaveBeenCalled();
  });
});
