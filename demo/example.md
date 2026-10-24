# ChatGPT DIL example / 导入演示

This is a synthetic example, with no private conversation data.

## Human

Show how binary cross entropy changes with the predicted probability.

## ChatGPT

For a positive label, \(L=-\log(p)\).

{@body const [prob,setProb] = DIL.useState(0.9)}
{@body const loss = -Math.log(Math.max(1e-9,prob))}
<box border radius="xl" padding={3} gap={3}>
  <text weight="medium">BCE interactive example / BCE 交互示例</text>
  <row justify="between"><text>Probability / 概率</text><text>{Math.round(prob*100)}%</text></row>
  <slider min={0.01} max={0.99} step={0.01} value={prob} onChange={setProb}/>
  <text>Loss / 损失：{loss.toFixed(3)}</text>
</box>

This chart uses illustrative values.

<Chart content={{"chartType":"bar","xKey":"name","series":[{"dataKey":"value","label":"Example"}],"data":[{"name":"A","value":3},{"name":"B","value":5}]}}/>

The code example below must remain literal text:

```html
<box>This is a code sample, not a live diagram.</box>
```

## Absolute value and distance

<LearningViz type_id="ABSOLUTE_VALUE_DISTANCE" initial_values={{"x":-3}}/>

## GELU and ReLU

<Graph expressions={[{"latex":"y=x\\frac{1+\\operatorname{erf}(x/\\sqrt{2})}{2}"},{"latex":"y=\\max(0,x)"}]}/>
