import RAPIER from '@dimforge/rapier3d-compat';

export const GRP = { GROUND: 1, STATIC: 2, PROP: 4, TRUCK: 8, BALL: 16, DEBRIS: 32 };
export const groups = (member, filter) => ((member << 16) | filter) >>> 0;
export const STEP = 1 / 60;
export { RAPIER };

export async function initPhysics() {
  await RAPIER.init();
  const world = new RAPIER.World({ x: 0, y: -30, z: 0 });
  world.timestep = STEP;
  const ground = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, -1, 0));
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(4000, 1, 4000).setFriction(0.9).setRestitution(0.1)
      .setCollisionGroups(groups(GRP.GROUND, GRP.TRUCK | GRP.BALL | GRP.DEBRIS)), ground);
  const events = new RAPIER.EventQueue(true);
  return {
    world, events, ground,
    recenter(x, z) {
      const t = ground.translation();
      if (Math.abs(t.x - x) > 1500 || Math.abs(t.z - z) > 1500) ground.setTranslation({ x, y: -1, z }, false);
    },
  };
}

export function yawQuat(rot) {
  return { x: 0, y: Math.sin(rot / 2), z: 0, w: Math.cos(rot / 2) };
}
