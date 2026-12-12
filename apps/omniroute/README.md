# OmniRoute 日本站前端

`index.html` 是 `new.puregamma.ai/omniroute` 的完整页面。运行中的 OmniRoute 服务从 `/app/index.html` 提供此文件。会员模型列表和对话请求仍由同源服务处理。

## 构建前端镜像

在装有当前日本站 API 基础镜像的 Docker 主机上，从此目录构建。生产发布应记录实际使用的基础镜像 ID 和 Git 提交。

```sh
docker build --build-arg RELAY_RUNTIME_IMAGE="$RELAY_RUNTIME_IMAGE" \
  --tag "puregamma-omniroute-ui:$GIT_COMMIT" .
```

将 `RELAY_RUNTIME_IMAGE` 设为该次发布确认的本地基础镜像，`GIT_COMMIT` 设为本次提交。镜像仅加入静态页面。部署沿用现有服务命令、非 root 用户、运行环境、网络、资源限制和服务代码只读挂载。移除旧部署对 `/app/index.html` 的单文件挂载，否则它会覆盖镜像内的页面。

先绑定临时回环端口，比较 `GET /omniroute` 的响应与仓库文件的 SHA-256，并检查 `GET /omniroute/models`。验证通过后切换到原服务端口。保留上一版容器及其配置可供回滚。后续重建同样使用带前端的镜像。
