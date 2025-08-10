# 贪吃蛇 Snake

一个零依赖、原生 HTML/CSS/JS 编写的贪吃蛇小游戏。

## 玩法
- 方向键 / WASD：控制移动
- 空格：暂停/继续
- 回车：重新开始
- 吃到食物加 1 分，撞墙或撞到自己则游戏结束。

## 运行
推荐用本地静态服务器打开，或直接双击 `index.html` 用浏览器打开。

1) Python 简易静态服务器

```bash
cd /workspace/snake
python3 -m http.server 8000
```
然后在浏览器打开 `http://localhost:8000/`。

2) 直接打开
- 用任意现代浏览器打开 `index.html` 即可。

## 特性
- 自适应画布尺寸（最多 640x640）
- 本地最高分持久化（localStorage）
- 支持键盘与触摸（滑动）控制
- 随分数逐步加速