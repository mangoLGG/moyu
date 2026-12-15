# 墨屿 · Moyu

墨屿是一款为 iPad 设计的免费中文 Markdown 阅读器。用 Safari 打开，从「文件」选一篇笔记就能读。文稿在设备上解析，进度和书签保存在本机。

![晨光中的湖面，一叶小舟驶过层叠的青山](./moyu/dist/assets/lake.webp)

## 在 iPad 上阅读

1. 用 Safari 打开墨屿站点，先试读一篇内置示例。还没有站点时，请先按下方「运行与部署」的步骤搭建。
2. 轻点「打开文件」，从「我的 iPad」或 iCloud 云盘选择文稿。批量导入可用「··· → 打开多个文件」，也可以在分屏时把文稿拖进阅读区。
3. 在侧栏按目录跳转，或用放大镜查找正文。轻点书签图标记下当前位置，下次从「我的书签」继续读。
4. 轻点 **Aa** 调整字体、字号、行距、版心和主题。轻点四角图标进入专注阅读。

**想离线阅读？** 在 Safari 中轻点「分享 → 添加到主屏幕」。第一次从主屏幕打开时保持联网，在「设置」中确认「离线资源已就绪」。Safari 和主屏幕上的应用可能分别保存阅读记录。

**选完文件没反应？** 先在系统「文件」里点云朵图标，等文稿下载完成后再打开。也可以用「··· → 粘贴文本」。更多方法见[使用与排错指南](./moyu/README.md)。

## 格式与隐私

- 支持 `.md`、`.markdown`、`.txt` 等文本文件，单篇上限 **5 MiB**。支持表格、任务列表、脚注、代码高亮和 KaTeX 公式。
- 文件选择器只接受 Markdown 和纯文本。墨屿不请求相机或相册权限，不上传文稿，也不改写原文件。
- 外部图片默认不加载。手动加载外部图片或打开外链时，浏览器会访问对应网站。
- 默认在当前浏览器保存文稿副本、书签和进度，不跨设备同步。关闭「设置 → 记住最近阅读」或清除网站数据会移除本地记录，请保留原文件。

## 运行与部署

仓库已包含[可部署的静态文件](./moyu/dist/)。在电脑上安装 Python 3 后，从仓库根目录运行以下命令。

```sh
python3 -m http.server 3000 --bind 127.0.0.1 --directory moyu/dist
```

在同一台电脑上访问 `http://127.0.0.1:3000/`。要在 iPad 上使用，请将 `moyu/dist/` **目录内的全部文件**按原有结构部署到 HTTPS 静态站点，然后在 Safari 打开站点网址。离线缓存需要浏览器和站点支持 Service Worker。

## 开发与测试

以下命令适用于 macOS 或 Linux，需要 Node.js、npm 和 Python 3。从仓库根目录进入项目子目录后，重新打包依赖、更新离线缓存并运行测试。

```sh
cd moyu
npm ci --prefix src
node src/bundle.cjs
python3 src/package.py Moyu.html
NODE_PATH="$PWD/src/node_modules" node tests/reader.test.cjs
node tests/offline.test.cjs
```

打包时生成的 `Moyu.html` 可用桌面浏览器单独打开。只需更新离线缓存版本时，运行 `python3 src/package.py` 即可。

[测试用例](./moyu/tests/) · [第三方依赖许可](./moyu/dist/vendor/licenses.txt)
