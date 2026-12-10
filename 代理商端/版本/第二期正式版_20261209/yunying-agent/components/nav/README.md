# 左侧导航公共组件（components/nav）

智小徽运营后台的侧边导航公共模块，供所有页面统一引用。**菜单只维护这一处**。

## 文件

| 文件 | 内容 |
|---|---|
| `nav.js` | 菜单树 `MENU`、图标 `ICON`、`findPath()`、`menuKey()`、`sideHTML()` |
| `nav.css` | 导航样式（`.sd` 容器 / `.mi` 菜单项 / `.sub` 子菜单） |

## 页面接入方式

根目录页面（如 index.html）：

```html
<head>
  ...
  <link rel="stylesheet" href="components/nav/nav.css">
</head>
<body>
  <!-- 必须在页面主脚本之前引入 -->
  <script src="components/nav/nav.js"></script>
</body>
```

`pages/<组名>/` 下的分组页面（注意 ../../ 前缀）：

```html
<link rel="stylesheet" href="../../components/nav/nav.css">
<script src="../../components/nav/nav.js"></script>
```

渲染处调用 `sideHTML()`（多页架构下由 core/app.js 的 render() 统一调用，组页面无需手动调用）。

跨组导航：点击其他组菜单项时，core/app.js 的 openPage 会自动跳转到对应组入口（URL hash 携带页面 key）。新增菜单叶子若属于某组，请确保该组 `pages/<组名>/pages.js` 已登记同名 key。

## 协作约定

1. **新增 / 改名 / 调整菜单位置**：只改 `nav.js` 中的 `MENU`，禁止在页面内另写导航。
2. 新增菜单叶子（`k`）后，需在页面配置 `P` 中登记同名 key，否则点击会提示"页面不存在"。
3. `final-alignment.js` 会按权限对 `sideHTML` 做二次包装过滤，改动 `sideHTML` 前请先阅读该文件。
4. 菜单图标如需新增，在 `ICON` 中补充 SVG path，并在 `MENU` 节点上用 `ic` 引用。
