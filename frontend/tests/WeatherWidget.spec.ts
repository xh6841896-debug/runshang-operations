import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import WeatherWidget from "../src/components/workspace/WeatherWidget.vue";

const original = Object.getOwnPropertyDescriptor(navigator, "geolocation");
const locate = vi.fn(), fetchWeather = vi.fn();
const position = { coords: { latitude: 26.075653, longitude: 119.3063 } } as GeolocationPosition;

/** 位置只能来自系统授权；失败不查询固定城市，不落盘坐标，也不接受卸载后的迟到定位结果。 */
describe("系统定位天气", () => {
  beforeEach(() => {
    locate.mockReset(); fetchWeather.mockReset().mockImplementation(async (url:string) => ({ ok:true, json:async () => url.includes("reverse-geocode-client") ? {city:"福州市",locality:"鼓楼区"} : {current:{temperature_2m:24.6,weather_code:2}} }));
    Object.defineProperty(navigator, "geolocation", { configurable: true, value: { getCurrentPosition: locate } }); vi.stubGlobal("fetch", fetchWeather);
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); if (original) Object.defineProperty(navigator, "geolocation", original); else Reflect.deleteProperty(navigator, "geolocation"); });
  it("查询系统返回的位置并显示天气，只发送取整后的临时网格坐标", async () => {
    const storage = vi.spyOn(Storage.prototype, "setItem"); locate.mockImplementation((success: PositionCallback) => success(position));
    const wrapper = mount(WeatherWidget); await flushPromises();
    const [url, init] = fetchWeather.mock.calls[0]!; const params = new URL(String(url)).searchParams;
    expect(params.get("latitude")).toBe("26.08"); expect(params.get("longitude")).toBe("119.31"); expect(params.get("timezone")).toBe("auto");
    expect(init).toMatchObject({ credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store" });
    const [cityUrl, cityInit] = fetchWeather.mock.calls.find(([request])=>String(request).includes("reverse-geocode-client"))!;
    expect(new URL(String(cityUrl)).searchParams).toEqual(new URLSearchParams({latitude:"26.08",longitude:"119.31",localityLanguage:"zh"}));
    expect(cityInit).toMatchObject({credentials:"omit",referrerPolicy:"no-referrer",cache:"no-store"});
    expect(wrapper.text()).toContain("25°"); expect(wrapper.text()).toContain("多云"); expect(wrapper.text()).toContain("福州"); expect(wrapper.text()).not.toContain("当前位置"); expect(wrapper.text()).not.toContain("Open-Meteo"); expect(wrapper.find("select").exists()).toBe(false); expect(storage).not.toHaveBeenCalled(); wrapper.unmount();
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
  it("城市查询失败仍显示天气并提示城市不可用，不伪造所在地", async () => {
    locate.mockImplementation((success:PositionCallback)=>success(position));
    fetchWeather.mockImplementation(async (url:string)=>({ok:!url.includes("reverse-geocode-client"),json:async()=>({current:{temperature_2m:25,weather_code:0}})}));
    const wrapper=mount(WeatherWidget); await flushPromises();
    expect(wrapper.text()).toContain("25°"); expect(wrapper.text()).toContain("城市暂不可用"); expect(wrapper.text()).not.toContain("福州"); expect(wrapper.find('[aria-label="重新定位"]').exists()).toBe(true); wrapper.unmount();
  });
  it("城市接口缺少名称时不采用默认城市", async () => {
    locate.mockImplementation((success:PositionCallback)=>success(position));
    fetchWeather.mockImplementation(async (url:string)=>({ok:true,json:async()=>url.includes("reverse-geocode-client")?{city:"",locality:""}:{current:{temperature_2m:25,weather_code:0}}}));
    const wrapper=mount(WeatherWidget); await flushPromises(); expect(wrapper.text()).toContain("城市暂不可用"); expect(wrapper.text()).toContain("25°"); wrapper.unmount();
  });
});
