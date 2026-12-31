# MOB-CORE-01 · 报名与通用桌扩展

## 验证当前工作树

在 `AgencyOS-Mobile` 下使用 Node 22.18+。`AGENCYOS_ROOT` 指向已备好 Web 依赖、包含新版扩展点的平台工作树；不要在该工作树重复应用 `mobile-base.patch`。

```powershell
$env:AGENCYOS_ROOT = 'D:\AI Project\AgencyOS\.agents\worktrees\rc-01-store-01'
node --test tests/mobile-extensions.test.mjs  # 仅源码预检，不构建
node scripts/check-both.mjs                 # 包含上面的预检
```

- 预检覆盖两种历史报名路径、当前工具栏插槽、重复注入、自动入口和实际 Web 源码。未设 `AGENCYOS_ROOT` 时只跳过实际工作树用例；双端检查则必须指定该变量。
- 双端检查还要求同级检出 `AgencyOS-Android` 和 `AgencyOS-HarmonyOS`。先检查两个保存适配器，再串行执行 Android、HarmonyOS 的 `check.mjs` 与 `bundle.mjs`，核对生成的 HTML：两端都含 `agency-android`，仅 HarmonyOS 含 `agency-harmony`。任一步失败返回非零，不自动回滚已生成的资源。
- 该命令重建并覆盖两个宿主各自的 `.runtime/assets/web`；旧的 `AGENCYOS_PLATFORM`、`AGENCYOS_HOST_ROOT`、`AGENCYOS_BUNDLE_OUT` 不决定这次输出。不要与宿主构建并行。它不安装依赖、不编译或签名原生包、不操作设备。通过后若源码未再变化，可在对应宿主执行 `python scripts/build.py --skip-web` 复用产物。
- 只有一个宿主时，保留各仓原有 `python scripts/build.py` 流程。历史 Web 工作树可使用原单端命令，但不能用要求新版插槽的双端预检作为历史版本验收。

## 扩展契约

1. 报名表单：普通报名和邀请预览共用 `GenericJoinForm.tsx` 的 `data-android-directory="join"`。这只是历史命名的样式钩子；样式由 `html.agency-android` 限定，不改变 Web 报名行为。`mobile/directory/patch.mjs` 对已标记的表单不再改写；仅为早期 SOC-01 的独立表单或更早的 `TableRoom` 内联 `handleJoin` 提供回退。
2. 通用桌：`TableRoom.tsx` 在 `roomExtensions` 对象中保留唯一的 `/* mobile:generic-tools */`。Web 默认无扩展。打包时 `mobile/generic/patch.mjs` 注册 `GenericTools`，平台仍控制查看权限、可用标签、当前页和线索板/地图按钮挂载点。工具栏只接收 `tab`、`tabs`、`setTab`、`dock`，不读取桌数据或报名凭证。旧版无插槽的房间仍使用原先的唯一锚点；已注入、重复插槽或不完整迁移会中止变换。
3. `scripts/extensions.mjs` 是 TypeScript 与 Vite 共用的入口。按目录名排序加载 `mobile/*/patch.mjs`，再向 `src/main.tsx` 追加每个 `mobile/*/index.ts` 的导入，包含设置入口。不要再手工导入或重复注册工具栏。两端仍各自解析 `@android/export/save`。
