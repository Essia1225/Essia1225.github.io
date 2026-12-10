把图片 / 视频放进这几个文件夹，刷新页面就会随机用一张。

头像：assets/avatars/

背景：assets/backgrounds/
  · 电脑（横屏）用的放 wide/   →  assets/backgrounds/wide/
  · 手机（竖屏）用的放 tall/   →  assets/backgrounds/tall/
  · 直接放在 backgrounds/ 根目录 = 通用，横竖屏都会用
  页面会先看当前是横屏还是竖屏：对应文件夹有东西就用它，没有就回退到根目录的通用图。

支持的格式：
  图片：.jpg  .png  .webp  .gif
  视频：.mp4  .webm（静音、自动循环播放；建议压到 5MB 以内，太大拖慢打开速度）

不支持 .pkg：
  那是 Wallpaper Engine 的场景包（内含 scene.json + 着色器 + 粒子），
  浏览器没法直接播放，要先用 WE 导出成 mp4 或截图再用。

命名两种方式，二选一：

① 数字命名（不用改任何代码）
   1.mp4、2.jpg、3.webp … 最多 12 张，中间缺号没关系。
   放在 wide/ 里就是 wide/1.mp4，tall/ 同理。

② 自己的文件名（比如 Mabel.jpg）
   打开 assets/list.js，写进对应的数组：
     avatars:     ["Mabel.jpg"],
     backgrounds: ["home.jpg", "夜.webp"],   ← 根目录（通用）
     wide:        ["home-wide.jpg"],         ← 电脑横图
     tall:        ["home-tall.jpg"]          ← 手机竖图

其他：
- 每次刷新随机换一张；有两张以上时每 12 秒自动轮播
- 头像建议正方形（自动裁圆）；背景建议横 1920×1080 / 竖 1080×1920 以上
- 都没有图时：头像显示字母 E，背景用自带的粉蓝渐变
