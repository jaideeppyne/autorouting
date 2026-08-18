import { expect, test } from "bun:test"
import { MultilayerIjump } from "../../MultilayerIjump"
import { ObstacleList3d } from "../../ObstacleList3d"

/**
 * Reproduction for "Multilayer Ijump: Remove wild trace jumps" (#92).
 *
 * When the router hits an obstacle and has to turn, it evaluates each open
 * (wall-free) perpendicular direction. For a wide-open direction it used to
 * offer a candidate `goalDistAlongTravelDir` away — but that value is an
 * *unsigned* projection of the goal onto the travel axis. In this branch the
 * goal is never actually ahead in the travel direction (the goal-directed case
 * is handled earlier), so the router jumped the full goal-axis distance in the
 * *wrong* direction: a "wild jump" that can land far outside the board.
 *
 * This test probes `getNeighbors` directly (deterministic, independent of the
 * greedy A* search order): the goal is placed far BELOW the node, so travelling
 * UP is away from the goal and should only go as far as is needed to clear the
 * obstacle — never all the way to the goal's axis distance.
 */
test("multi-layer ijump: turning around an obstacle does not emit a wild jump away from the goal", () => {
  const obstacle = {
    type: "rect" as const,
    layers: ["top"],
    center: { x: 1.5, y: 0 },
    width: 1,
    height: 2, // occupies x:1..2, y:-1..1 — directly to the right of the node
    connectedTo: ["other_net"],
  }

  const autorouter = new MultilayerIjump({
    input: {
      layerCount: 2,
      bounds: { minX: -20, maxX: 20, minY: -20, maxY: 20 },
      obstacles: [obstacle],
      connections: [],
    } as any,
    OBSTACLE_MARGIN: 0.15,
  })
  // Hand-build the minimal search state getNeighbors reads.
  autorouter.obstacles = new ObstacleList3d(2, [obstacle as any])
  const obstacleWithEdges = autorouter.obstacles.obstacles[0]

  // Goal is far below; startNode to the left.
  autorouter.goalPoint = { x: 0, y: -10, l: 0 } as any
  autorouter.startNode = { x: -3, y: 0, l: 0 } as any

  // Node sitting just left of the obstacle, having travelled rightward from its
  // parent and hit the obstacle, so "forward" (right) is blocked and it must turn.
  const node: any = {
    x: 0,
    y: 0,
    l: 0,
    g: 0,
    h: 0,
    f: 0,
    parent: { x: -3, y: 0, l: 0, obstacleHit: undefined },
    obstacleHit: obstacleWithEdges,
  }

  const neighbors = autorouter.getNeighbors(node)

  // Travelling UP (+y) is away from the goal (y = -10). The obstacle only
  // reaches y = 1, so clearing it needs to travel to ~y = 1.15. Before the fix
  // an extra neighbor was emitted at y = +10 (= |node.y - goal.y|), a wild jump.
  const upwardYs = neighbors.map((n) => n.y).filter((y) => y > 0)
  const maxUpwardY = upwardYs.length ? Math.max(...upwardYs) : 0

  // Clearing the obstacle needs only ~1.15mm of upward travel; anything beyond a
  // small multiple of that is a wild jump away from the goal.
  expect(maxUpwardY).toBeLessThan(3)

  // Sanity: the legitimate goal-directed candidate (downward, toward the goal)
  // is still present.
  expect(neighbors.some((n) => n.y < -1)).toBe(true)
})
