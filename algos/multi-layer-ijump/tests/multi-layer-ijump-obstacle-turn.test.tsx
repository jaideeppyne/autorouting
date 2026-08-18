import { expect, test } from "bun:test"
import { Circuit } from "@tscircuit/core"
import { getSimpleRouteJson } from "solver-utils"
import { getDebugSvg } from "../../infinite-grid-ijump-astar/tests/fixtures/get-debug-svg"
import { MultilayerIjump } from "../MultilayerIjump"

const OneByOnePad = (props: {
  name: string
  pcbX?: number
  pcbY?: number
  layer: string
}) => (
  <chip name={props.name} pcbX={props.pcbX} pcbY={props.pcbY}>
    <footprint>
      <smtpad
        pcbX={0}
        pcbY={0}
        shape="rect"
        width="1mm"
        height="1mm"
        layer={props.layer as any}
        portHints={["pin1"]}
      />
    </footprint>
  </chip>
)

// Simplified reproduction for #92 ("remove wild trace jumps"): the trace has to
// turn around an obstacle whose far side is open, which is exactly the
// situation that used to trigger a wild jump away from the goal. This debug
// snapshot documents the clean turn produced after the fix.
test("multi-layer ijump: clean turn around an obstacle (no wild jump)", () => {
  const circuit = new Circuit()

  circuit.add(
    <board width="16mm" height="10mm" routingDisabled>
      <OneByOnePad name="U1" pcbX={-6} pcbY={-4} layer="top" />
      <OneByOnePad name="U2" pcbX={6} pcbY={-4} layer="top" />
      <OneByOnePad name="U_obstacle" pcbX={0} pcbY={-4} layer="top" />
      <trace from=".U1 > .pin1" to=".U2 > .pin1" />
    </board>,
  )

  const inputCircuitJson = circuit.getCircuitJson()
  const input = getSimpleRouteJson(inputCircuitJson, { layerCount: 2 })

  const autorouter = new MultilayerIjump({
    input,
    debug: true,
  })

  const solution = autorouter.solveAndMapToTraces()

  expect(
    getDebugSvg({ inputCircuitJson, autorouter, solution }),
  ).toMatchSvgSnapshot(import.meta.path)

  expect(solution).toHaveLength(1)
})
