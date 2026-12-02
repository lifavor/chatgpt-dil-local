---
tags:
  - inbox
created: 2026-12-02
captured_at: 2026-12-02 23-21-51
---

## 为什么需要 C 和 Z 两套东西？

你可以把它理解成一个带门控的特征压缩过程：

- C 保存真正要压缩的内容。
- Z 决定每个通道应该从哪些 Token 获取多少信息。

例如，假设压缩 4 个 Token，每个 Token 的 KV 向量只有 3 维：


```chatgpt-dil
<box border radius="lg" padding={3} gap={3}>
  **C：真正被压缩的内容**
  <table>
    <table-row>
      <table-cell width="25%">Token</table-cell>
      <table-cell align="center">通道 1</table-cell>
      <table-cell align="center">通道 2</table-cell>
      <table-cell align="center">通道 3</table-cell>
    </table-row>
    <table-row>
      <table-cell>{"T1"}</table-cell>
      <table-cell align="center">{0.2}</table-cell>
      <table-cell align="center">{0.7}</table-cell>
      <table-cell align="center">{0.3}</table-cell>
    </table-row>
    <table-row>
      <table-cell>{"T2"}</table-cell>
      <table-cell align="center">{0.8}</table-cell>
      <table-cell align="center">{0.1}</table-cell>
      <table-cell align="center">{0.5}</table-cell>
    </table-row>
    <table-row>
      <table-cell>{"T3"}</table-cell>
      <table-cell align="center">{0.3}</table-cell>
      <table-cell align="center">{0.9}</table-cell>
      <table-cell align="center">{0.2}</table-cell>
    </table-row>
    <table-row>
      <table-cell>{"T4"}</table-cell>
      <table-cell align="center">{0.5}</table-cell>
      <table-cell align="center">{0.4}</table-cell>
      <table-cell align="center">{0.8}</table-cell>
    </table-row>
  </table>
  **Z：决定每个通道的压缩权重**
  <table>
    <table-row>
      <table-cell width="25%">Token</table-cell>
      <table-cell align="center">通道 1</table-cell>
      <table-cell align="center">通道 2</table-cell>
      <table-cell align="center">通道 3</table-cell>
    </table-row>
    <table-row>
      <table-cell>{"T1"}</table-cell>
      <table-cell align="center">{3}</table-cell>
      <table-cell align="center">{0}</table-cell>
      <table-cell align="center">{0}</table-cell>
    </table-row>
    <table-row>
      <table-cell>{"T2"}</table-cell>
      <table-cell align="center">{1}</table-cell>
      <table-cell align="center">{0}</table-cell>
      <table-cell align="center">{1}</table-cell>
    </table-row>
    <table-row>
      <table-cell>{"T3"}</table-cell>
      <table-cell align="center">{0}</table-cell>
      <table-cell align="center">{3}</table-cell>
      <table-cell align="center">{0}</table-cell>
    </table-row>
    <table-row>
      <table-cell>{"T4"}</table-cell>
      <table-cell align="center">{0}</table-cell>
      <table-cell align="center">{1}</table-cell>
      <table-cell align="center">{3}</table-cell>
    </table-row>
  </table>
  <caption>以上数字仅用于说明门控机制，并非 DeepSeek 的真实参数。</caption>
</box>
```


例如：

- 通道 1 可能主要保留 T1 的信息。
- 通道 2 可能主要保留 T3 的信息。
- 通道 3 可能主要保留 T4 的信息。

这就比简单地对 4 个 Token 做平均池化灵活得多。

注意，Z 不是最终的 Attention Score，而是 Compressor 内部的门控 Logits。

## Ca、Cb 为什么又要分成 a、b 两组？

这里才是 CSA 比较有意思的设计：**重叠窗口压缩（Overlapping Compression）。**

假设压缩率 $m=4$，每 4 个 Token 产生一个压缩 KV 条目。

第 $i$ 个压缩条目并不是只使用 4 个 Token，而是使用两个相邻区间：


$$
C_i^{Comp}=
\sum_{j=4i}^{4i+3}S_j^a\odot C_j^a
+
\sum_{j=4i-4}^{4i-1}S_j^b\odot C_j^b
$$


例如：


```chatgpt-dil
<box border radius="lg" padding={3} gap={3}>
  **生成压缩条目 C1**
  <text color="secondary" size="xs">上一块使用 b 分支，当前块使用 a 分支</text>
  <row gap={1}>
    {#each [1,2,3,4] as n}
      <box flex="1" background="rgba(245,158,11,0.18)" radius="sm" padding={2} align="center">
        <text size="xs" weight="semibold">T{n}</text>
        <text size="xs" color="secondary">Cb</text>
      </box>
    {/each}
    {#each [5,6,7,8] as n}
      <box flex="1" background="rgba(16,185,129,0.16)" radius="sm" padding={2} align="center">
        <text size="xs" weight="semibold">T{n}</text>
        <text size="xs" color="secondary">Ca</text>
      </box>
    {/each}
  </row>
  <box align="center">
    <icon name="arrow-down" color="secondary"/>
    **Softmax 加权聚合**
    <icon name="arrow-down" color="secondary"/>
  </box>
  <box background="rgba(59,130,246,0.12)" radius="md" padding={3} align="center">
    **Compressed KV C1**
    <text color="secondary" size="xs">融合 T1～T8</text>
  </box>
  <divider color="subtle"/>
  **生成压缩条目 C2**
  <row gap={1}>
    {#each [5,6,7,8] as n}
      <box flex="1" background="rgba(245,158,11,0.18)" radius="sm" padding={2} align="center">
        <text size="xs" weight="semibold">T{n}</text>
        <text size="xs" color="secondary">Cb</text>
      </box>
    {/each}
    {#each [9,10,11,12] as n}
      <box flex="1" background="rgba(16,185,129,0.16)" radius="sm" padding={2} align="center">
        <text size="xs" weight="semibold">T{n}</text>
        <text size="xs" color="secondary">Ca</text>
      </box>
    {/each}
  </row>
  <box align="center">
    <icon name="arrow-down" color="secondary"/>
  </box>
  <box background="rgba(59,130,246,0.12)" radius="md" padding={3} align="center">
    **Compressed KV C2**
    <text color="secondary" size="xs">融合 T5～T12</text>
  </box>
  <badge color="success">T5～T8 被相邻条目共享</badge>
</box>
```


这样设计的好处是：

- 不会在每 4 个 Token 的边界处完全切断信息。
- 相邻压缩条目具有部分重叠的信息。
- 最终压缩率仍然是 4:1，而不是 8:1。

因此 a、b 并不是 K、V 的缩写，而是两个用于构造重叠压缩窗口的独立投影分支。（[DeepSeek-V4: Towards Highly Efficient Million-Token Context Intelligence](https://rt.http3.lol/index.php?q=aHR0cHM6Ly9hcnhpdi5vcmcvaHRtbC8yNjA2LjE5MzQ4djE&utm_source=chatgpt.com) · [v4-attn-notes/docs/notes/01-csa-hca-definition.md at main · zyeric/v4-attn-notes](https://github.com/zyeric/v4-attn-notes/blob/main/docs/notes/01-csa-hca-definition.md?utm_source=chatgpt.com)）


```mermaid
flowchart TB
    A["输入 Hidden States<br/>H ∈ R^(N × D)"]

    A --> B["KV Compressor<br/>压缩历史 KV"]
    A --> C["Q Projection<br/>生成 Attention Query"]

    B --> D["Compressed KV<br/>4× 序列压缩"]
    D --> E["Lightning Indexer<br/>Query 与压缩 Indexer Key 匹配"]
    C --> E

    E --> F["Top-K Sparse Selection<br/>选出相关的历史 KV 条目"]

    F --> G["Sparse KV<br/>选中的压缩历史 KV"]

    H["SWA KV<br/>最近 128 个原始 Token"]

    G --> I["Core Attention<br/>局部 KV + Top-K 压缩历史 KV"]
    H --> I

    I --> J["Attention Output"]

    classDef input fill:#dbeafe,stroke:#3b82f6,color:#1e3a8a
    classDef compressor fill:#d1fae5,stroke:#10b981,color:#065f46
    classDef indexer fill:#fef3c7,stroke:#d97706,color:#92400e
    classDef output fill:#ede9fe,stroke:#8b5cf6,color:#4c1d95

    class A input
    class B,D,G,H compressor
    class C,E,F indexer
    class I,J output
```




```chatgpt-dil
<box border radius="lg" padding={3} gap={3}>
  **第一阶段：从 Hidden States 生成四组投影**
  <box background="rgba(59,130,246,0.09)" radius="md" padding={2} align="center">
    **Hidden States H**
    <text color="secondary" size="xs">[N, D]</text>
  </box>
  <box align="center">
    <icon name="arrow-down" color="secondary"/>
    **4 个独立 Linear Projection**
  </box>
  <grid columns={2} gap={2}>
    <grid-item>
      <box background="rgba(16,185,129,0.10)" radius="md" padding={2} gap={1}>
        **内容分支**
        \(C^a=HW^{aKV}\)
        \(C^b=HW^{bKV}\)
        <text color="secondary" size="xs">待加权的 KV 内容</text>
      </box>
    </grid-item>
    <grid-item>
      <box background="rgba(245,158,11,0.10)" radius="md" padding={2} gap={1}>
        **权重分支**
        \(Z^a=HW^{aZ}\)
        \(Z^b=HW^{bZ}\)
        <text color="secondary" size="xs">生成压缩门控 Logits</text>
      </box>
    </grid-item>
  </grid>
  <divider color="subtle"/>
  **第二阶段：以 C1 为例，取两个相邻 Block**
  <text color="secondary" size="xs">Block 0：T1～T4；Block 1：T5～T8</text>
  <grid columns={2} gap={2}>
    <grid-item>
      <box background="rgba(245,158,11,0.09)" radius="md" padding={2} gap={2}>
        **前一个 Block：b 分支**
        {#each [1,2,3,4] as n}
          <row align="center" justify="between">
            <text size="xs" weight="medium">T{n}</text>
            <badge color="success">Cb{n}</badge>
            <badge color="warning">Zb{n}</badge>
          </row>
        {/each}
        <caption>对应 B⁽ᵇ⁾</caption>
      </box>
    </grid-item>
    <grid-item>
      <box background="rgba(16,185,129,0.09)" radius="md" padding={2} gap={2}>
        **当前 Block：a 分支**
        {#each [5,6,7,8] as n}
          <row align="center" justify="between">
            <text size="xs" weight="medium">T{n}</text>
            <badge color="success">Ca{n}</badge>
            <badge color="warning">Za{n}</badge>
          </row>
        {/each}
        <caption>对应 B⁽ᵃ⁾</caption>
      </box>
    </grid-item>
  </grid>
  <divider color="subtle"/>
  **第三阶段：Z 拼接，而不是 C 拼接后单独计算**
  <box background="rgba(245,158,11,0.09)" radius="md" padding={3} gap={2}>
    <text weight="semibold" size="sm">Z 分支先各自加位置偏置</text>
    <math block value="Z^b_{0:3}+B^b"/>
    <math block value="Z^a_{4:7}+B^a"/>
    <box align="center">
      <icon name="arrow-down" color="secondary"/>
    </box>
    <box border radius="md" padding={2} align="center">
      **沿序列维度拼接**
      <math block value="Z^{joint}=[Z^a_{4:7}+B^a;\\ Z^b_{0:3}+B^b]"/>
      <badge color="warning">[8, c]</badge>
    </box>
    <box align="center">
      <icon name="arrow-down" color="secondary"/>
      **统一 Softmax**
    </box>
    <box background="rgba(16,185,129,0.10)" radius="md" padding={2} align="center">
      **得到 8 组权重**
      <math block value="[S^a_{4:7};S^b_{0:3}]"/>
      <text size="xs" color="secondary">每个通道独立归一化，8 个位置权重之和为 1</text>
    </box>
  </box>
  <divider color="subtle"/>
  **第四阶段：C 分支按照对应权重加权求和**
  <box background="rgba(16,185,129,0.09)" radius="md" padding={3} gap={2}>
    <math block value="C_1^{Comp}=\\sum_{j=4}^{7}S_j^a\\odot C_j^a"/>
    <math block value="+\\sum_{j=0}^{3}S_j^b\\odot C_j^b"/>
    <box align="center">
      <icon name="arrow-down" color="secondary"/>
    </box>
    <box background="rgba(59,130,246,0.12)" radius="md" padding={3} align="center">
      **Compressed KV C1**
      <text color="secondary" size="xs">一个 c 维压缩条目</text>
    </box>
  </box>
</box>
```

