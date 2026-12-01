import { computed, ref } from 'vue';

/**
 * 脱离 SidebarProvider 独立挂载时的最小上下文。
 *
 * 布局包的侧栏区域会被单测单独 mount，直接调用 useSidebar() 会抛
 * "must be used within Sidebar"。这里给一个无副作用的本地实例，
 * 让组件既能嵌在 Provider 里用官方状态，也能单独渲染。
 */
export function createFallbackSidebarContext() {
  const open = ref(true);
  const isMobile = ref(false);
  const openMobile = ref(false);

  return {
    state: computed<'expanded' | 'collapsed'>(() =>
      open.value ? 'expanded' : 'collapsed',
    ),
    open,
    setOpen: (value: boolean) => {
      open.value = value;
    },
    isMobile,
    openMobile,
    setOpenMobile: (value: boolean) => {
      openMobile.value = value;
    },
    toggleSidebar: () => {
      open.value = !open.value;
    },
  };
}
