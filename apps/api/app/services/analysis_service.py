"""Analysis service - 调用 LLM 完成一次分析并落库。"""
from __future__ import annotations

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.analysis import Analysis
from app.models.task import Task
from app.services.llm import AnalysisResult as LLMAnalysisResult
from app.services.llm import LLMClient, LLMResponse
from app.services.llm.prompts import build_messages


class AnalysisProviderError(RuntimeError):
    """Raised when the configured model provider cannot complete an analysis."""


async def analyze_content(
    llm: LLMClient, task_type: str, title: str, description: str
) -> tuple[LLMResponse, LLMAnalysisResult]:
    messages = build_messages(task_type, title, description)
    try:
        response = await llm.chat(messages)
    except Exception as exc:
        raise AnalysisProviderError("模型服务暂时不可用") from exc
    if response.parsed is None:
        raise AnalysisProviderError("模型未返回可用的结构化结果")
    return response, response.parsed


class AnalysisService:
    def __init__(self, db: AsyncSession, llm_client: LLMClient):
        self.db = db
        self.llm = llm_client

    async def analyze_task(self, task: Task) -> Analysis:
        """Run an analysis and persist its result and updated task state."""
        task.status = "analyzing"
        await self.db.commit()

        try:
            resp, result = await analyze_content(
                self.llm, task.task_type, task.title, task.description
            )
        except AnalysisProviderError:
            task.status = "failed"
            await self.db.commit()
            raise

        analysis = Analysis(
            task_id=task.id,
            provider=resp.provider,
            model=resp.model,
            prompt_version="v1",
            risk_level=result.risk_level.value,
            result_json=result.model_dump(),
            tokens_used=int(resp.usage.get("total_tokens", 0)),
            raw_response=None,
        )
        self.db.add(analysis)

        # 分析与任务状态在同一事务提交，避免只保存其中一项。
        task.risk_level = result.risk_level.value
        task.status = "waiting_confirmation"

        await self.db.commit()
        await self.db.refresh(analysis)
        return analysis
