# AgencyOS Mobile · 0.1.0

Android 和 HarmonyOS 共用的移动界面、构建脚本与桌面回归。它不是独立服务，也不包含用户数据。上游 Web 负责路由、业务逻辑、消息与权限；这里维护移动端样式、表单和工具侧挂。原生宿主负责选服、同源资源、返回、文件及设备联调。

## 检出布局

在本仓同级检出所需的 `AgencyOS-Android` 或 `AgencyOS-HarmonyOS`，不必同时具备两端。`AGENCYOS_ROOT` 指向已有依赖的 AgencyOS Web 工作树。Node 22.18+，测试另需已构建的上游服务与模块 SDK、Python 3.10+、Playwright/Chromium、回环 MongoDB。

上游版本 `51805bace0c9e52042132274a8685929d1cf0103`，另需 M1–M3.5 移动适配。已包含适配的工作树切勿重复套用。否则在该版本的干净临时检出根目录，依次 `git apply --check ../AgencyOS-Mobile/docs/mobile-base.patch`、`git apply ../AgencyOS-Mobile/docs/mobile-base.patch`。只含 40 个前端文件，规范化后 apps/web/src 树 `53be3537549f1374af3140ce8df1b4e428687bb1`。

## 构建契约

两端均在各自仓库执行 `python scripts/build.py`。宿主设定 `AGENCYOS_PLATFORM=android|harmony`、`AGENCYOS_HOST_ROOT`，产物只写本仓或相邻宿主的 `.runtime/assets/web`。不安装依赖，不修改上游。`scripts/check.mjs` 走与打包相同的源码变换和保存适配器。

- `mobile/*/index.ts` 自动引入；`patch.mjs` 按文件名与唯一锚点修改内存副本。升级 Web 时逐项确认锚点，不要放宽计数。
- `@android`、`agency-android`、`__agencyAndroidBack`、`/__android__/server` 是历史跨端兼容名，不代表设备平台。鸿蒙另有 `agency-harmony`。`@android/export/save` 只解析到各宿主的 `mobile/export/save.ts`，文件协议不交叉。
- 资源内嵌，接口 /api 与 /socket.io 走用户选择的服务器。不能离线跑团。测试只能使用本机临时账号。

## 隔离回归

```powershell
$env:AGENCYOS_ROOT='D:\AI Project\AgencyOS\.agents\worktrees\rc-01-store-01'
node tests/clone.mjs
python mobile/lifecycle/test_back.py
node tests/fixture.mjs
```

出现 Fixture ready 后，在本仓另一终端运行其中一个目标；每轮使用新夹具，勿重用已建分公司的桌：

```powershell
python tests/apk_ui.py --archive ../AgencyOS-HarmonyOS/entry/build/default/outputs/default/entry-default-unsigned.hap
# 或 python tests/apk_ui.py --archive ../AgencyOS-Android/build/AgencyOS-preview.apk
New-Item -ItemType File .runtime/fixture/stop
```

确认原终端报告临时库和账号已删除。夹具仅监听 127.0.0.1:5378，最长 30 分钟；不要上传 .runtime。此测试在桌面浏览器使用归档内真实页面，不代替原生验收。许可见 LICENSE 及上游资源声明。
