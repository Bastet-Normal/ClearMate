# ClearMate

ClearMate 帮你整理网购售后、自动续费和可疑消息。贴入文字，或添加截图、PDF 和文本文件，核对提取的事实，再准备沟通材料与下一步行动。

## 使用方式

- **网购售后**可整理订单、实物与沟通记录，准备平台客服稿和消费投诉草稿。
- **自动续费**按支付渠道提示核对扣款、关闭续费和保留记录，并分别记录关停与退款诉求。
- **可疑消息**展示触发提醒的原句，按是否可能已有损失排列下一步，并支持预览后分享摘要。
- **我的事情**支持同类事项分别起草、续办和保存。可以记录跟进日期、进展和证据，下载日历提醒，或单独备份一件事。

输入和分析默认留在设备端。工作区使用 IndexedDB，并按访客或当前账户区分。设置页可以预览、合并、替换和下载工作区备份。备份可能含本人确认的资料与证据，请妥善保存。来自电脑版旧版本的本地账户事项会在同一账户首次打开工作区时读取。旧版自建服务账户的任务可从旧版 JSON 备份手动恢复到已确认的服务工作区。

OCR 的运行时和中文模型随站点分发，识别在浏览器内执行。语音输入由支持 Web Speech 的浏览器提供，并在启动前说明数据处理方式。云端辅助默认关闭，启用后每次发送前可确认接收方与待发送的文本。设置里的姓名和电话用于设备端填表。

## 前端开发与验证

需要 Node.js 24。游客流程不需要 API Key 或账号服务。

```bash
cd apps/web
npm ci
npm run dev
```

打开 [http://localhost:3000](http://localhost:3000)。

```bash
npm run lint
npm run typecheck
npm test
npm audit --omit=dev --audit-level=high
npm run build
```

默认静态导出到 `out/`，生产路径前缀是 `/ClearMate`。部署在自有域名根路径时，可执行 `NEXT_PUBLIC_BASE_PATH="" npm run build`。在根路径静态构建后，可用 `python3 -m http.server 3000 --directory out` 预览。推送到 `main` 后，GitHub Actions 会测试 API，并在远程 Mac 的原生 Safari 中验证导出的网页，通过后部署到 [GitHub Pages](https://bastet-normal.github.io/ClearMate/)。

## 自建 API

需要 Python 3.11。默认是 SQLite 与模拟模型。模拟模型适合联调，页面会继续展示设备端整理结果。

```bash
cd apps/api
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -c constraints.txt -e ".[dev]"
ruff check app alembic
pytest -q
uvicorn app.main:app --host 127.0.0.1 --port 8000
```

交互文档位于 [http://127.0.0.1:8000/api/docs](http://127.0.0.1:8000/api/docs)。在 ClearMate 设置里选择自建服务，保存地址并登录该服务的账户。网页使用 `/api/v1/analysis-preview` 获取模型补充，案件和跟进留在设备端。

新 PostgreSQL 数据库使用 `alembic upgrade head` 初始化。对已经由旧版创建表的数据库，先备份，并将表结构、约束和索引与初始迁移核对。如果全部匹配初始迁移，再执行 `alembic stamp 20261124_01`，后续升级继续使用 Alembic。

## 容器化本地联调

```bash
docker compose -f infra/docker-compose.yml up --build
```

Compose 在已有健康检查的 PostgreSQL 上初始化数据库，随后启动 API 和静态网页。网页和 API 分别监听宿主机回环地址的 3000 与 8000 端口。数据库和上传文件使用持久卷。公开服务运行前，需要配置实际域名、HTTPS、独立的生产环境密钥与允许的来源。

## 目录

| 目录 | 内容 |
|---|---|
| `apps/web` | 办理工作台、规则、OCR、事项与备份 |
| `apps/api` | 认证、任务、文件、模型分析和迁移 |
| `infra` | 容器构建与本地联调入口 |
| `docs` | 产品设计、架构以及试点计划 |

消费判断和材料草稿由用户核对后使用。官方依据在对应事项的「事实与证据」中列出。
