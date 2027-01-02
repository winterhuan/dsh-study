// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  Badge,
  ConfirmBanner,
  Disclosure,
  EmptyState,
  FilterBar,
  FilterChip,
  InlineNotice,
  LoadingSpinner,
  MetricGrid,
  MetricTile,
  normalizeSubjectKey,
  PageShell,
  SectionHeader,
  SplitWorkspace,
  StepIndicator,
  subjectBadgeTone,
  SubjectSpine,
  Surface,
  TeachingAidFrame,
} from '../../src/student/client/design-system/components/index.ts'

afterEach(cleanup)

describe('Warm Study Desk design-system primitives', () => {
  it('normalizes Chinese, Math, English, and unknown subject labels consistently', () => {
    expect(normalizeSubjectKey('语文')).toBe('chinese')
    expect(normalizeSubjectKey('Chinese Reading')).toBe('chinese')
    expect(normalizeSubjectKey('数学')).toBe('math')
    expect(normalizeSubjectKey('MATH')).toBe('math')
    expect(normalizeSubjectKey('英语')).toBe('english')
    expect(normalizeSubjectKey('English')).toBe('english')
    expect(normalizeSubjectKey('科学')).toBe('other')
    expect(normalizeSubjectKey(undefined)).toBe('other')

    expect(subjectBadgeTone('语文')).toBe('chinese')
    expect(subjectBadgeTone('数学')).toBe('math')
    expect(subjectBadgeTone('英语')).toBe('english')
    expect(subjectBadgeTone('历史')).toBe('neutral')
  })

  it('renders PageShell, Surface, SplitWorkspace, SectionHeader, Badge, and SubjectSpine', () => {
    const { container } = render(
      <PageShell
        title="知识库"
        subtitle="课本、错题与题库"
        eyebrow="学习空间"
        actions={<button type="button">导入课本</button>}
        navigation={<nav aria-label="主导航">书架</nav>}
      >
        <SplitWorkspace
          variant="three-col"
          sidebar={<div>左侧目录</div>}
          aside={<div>右侧检查器</div>}
          stickyRails
        >
          <Surface variant="focus" as="section">
            <SectionHeader title="今日课本" count={3} subtitle="共 3 册" />
            <div>
              <SubjectSpine subject="数学" />
              <Badge tone="math" dot>数学</Badge>
            </div>
          </Surface>
        </SplitWorkspace>
      </PageShell>,
    )

    expect(screen.getByRole('heading', { level: 1, name: '知识库' })).toBeTruthy()
    expect(screen.getByText('课本、错题与题库')).toBeTruthy()
    expect(screen.getByRole('button', { name: '导入课本' })).toBeTruthy()
    expect(screen.getByText('左侧目录')).toBeTruthy()
    expect(screen.getByText('右侧检查器')).toBeTruthy()
    expect(screen.getByRole('heading', { level: 3, name: '今日课本' })).toBeTruthy()
    expect(screen.getByText('3')).toBeTruthy()
    expect(container.querySelector('[data-subject="math"]')).toBeTruthy()
  })

  it('supports interactive MetricTile filter toggles and FilterBar search + chips', () => {
    const onTileClick = vi.fn()
    const onSearchChange = vi.fn()
    const onChipClick = vi.fn()

    render(
      <>
        <MetricGrid columns={2}>
          <MetricTile label="待核对错题" value={5} unit="道" active onClick={onTileClick} />
          <MetricTile label="已掌握" value={12} detail="本周 +3" />
        </MetricGrid>
        <FilterBar
          search={{ value: '', onChange: onSearchChange, placeholder: '搜索题干' }}
          chips={<FilterChip label="语文" count={4} active={false} onClick={onChipClick} />}
        />
      </>,
    )

    const metricBtn = screen.getByRole('button', { name: /待核对错题/ })
    expect(metricBtn.getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(metricBtn)
    expect(onTileClick).toHaveBeenCalledOnce()

    fireEvent.change(screen.getByRole('searchbox', { name: '搜索题干' }), { target: { value: '分数' } })
    expect(onSearchChange).toHaveBeenCalledWith('分数')

    const chip = screen.getByRole('button', { name: /语文/ })
    expect(chip.getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(chip)
    expect(onChipClick).toHaveBeenCalledOnce()
  })

  it('supports controlled and uncontrolled Disclosure, StepIndicator, Feedback, and TeachingAidFrame', () => {
    const onSelectStep = vi.fn()
    const onConfirm = vi.fn()
    const onCancel = vi.fn()

    render(
      <>
        <Disclosure summary="低频维护选项" subtitle="排除页与总页数">
          <p>隐藏内容</p>
        </Disclosure>
        <StepIndicator
          ariaLabel="核对步骤"
          onSelect={onSelectStep}
          steps={[
            { id: 'verify', label: '核对错题', status: 'completed' },
            { id: 'link', label: '关联课本', status: 'current', description: '选择对应单元' },
          ]}
        />
        <LoadingSpinner label="正在整理" />
        <EmptyState title="暂无错题" description="拍照导入后会自动出现在这里" />
        <InlineNotice tone="parent" title="家长模式">正在查看学习档案</InlineNotice>
        <ConfirmBanner
          tone="danger"
          title="确认切换练习？"
          confirmLabel="切换"
          cancelLabel="取消"
          onConfirm={onConfirm}
          onCancel={onCancel}
        />
        <TeachingAidFrame kindLabel="动画微课" title="分数加法演示" footer={<span>进度 1/4</span>}>
          <div>微课舞台</div>
        </TeachingAidFrame>
      </>,
    )

    // Uncontrolled Disclosure starts closed and opens on click
    expect(screen.queryByText('隐藏内容')).toBeNull()
    const trigger = screen.getByRole('button', { name: /低频维护选项/ })
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(trigger)
    expect(trigger.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByText('隐藏内容')).toBeTruthy()

    // StepIndicator
    fireEvent.click(screen.getByRole('button', { name: /关联课本/ }))
    expect(onSelectStep).toHaveBeenCalledWith('link')

    // Feedback & ConfirmBanner
    expect(screen.getAllByRole('status')).toHaveLength(2)
    expect(screen.getByText('正在整理')).toBeTruthy()
    expect(screen.getByText('暂无错题')).toBeTruthy()
    expect(screen.getByText('家长模式')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '切换' }))
    fireEvent.click(screen.getByRole('button', { name: '取消' }))
    expect(onConfirm).toHaveBeenCalledOnce()
    expect(onCancel).toHaveBeenCalledOnce()

    // TeachingAidFrame
    expect(screen.getByText('动画微课')).toBeTruthy()
    expect(screen.getByText('分数加法演示')).toBeTruthy()
    expect(screen.getByText('微课舞台')).toBeTruthy()
    expect(screen.getByText('进度 1/4')).toBeTruthy()
  })
})
