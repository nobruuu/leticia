import assert from 'node:assert/strict';

// Helpers injected only into test browser contexts; no application globals added.
export async function installRuntimeHelpers(context) {
  await context.addInitScript(() => {
    if (window !== window.top) return;
    const app = () => document.getElementById('app')?.__vue_app__;
    // Public app.config.globalProperties provides router/store. Component-owned
    // timer state has no public lookup API: keep VNode traversal here.
    const rootInstance = () => app()?._container?._vnode?.component;
    function find(vnode, name) {
      if (!vnode) return null;
      if (vnode.component) {
        const instance = vnode.component;
        if (instance.type.name === name || instance.proxy?.$options.name === name) return instance.proxy;
        const found = find(instance.subTree, name);
        if (found) return found;
      }
      if (Array.isArray(vnode.children)) for (const child of vnode.children) {
        const found = find(child, name);
        if (found) return found;
      }
      return null;
    }
    window.flowTestRuntime = {
      app,
      globals: () => app().config.globalProperties,
      root: () => rootInstance().proxy,
      component: name => find(app()._container._vnode, name)
    };
  });
}

// Only the deliberately failed progress save may produce a resource error.
export function assertResourceErrors(messages, expectedSnapshotFailure = false) {
  for (const message of messages) {
    const snapshot = expectedSnapshotFailure && message.includes('503') && message.includes('/v1/userdata/flow-browser-fixture');
    assert(snapshot, `Unexpected resource error: ${message}`);
  }
}
