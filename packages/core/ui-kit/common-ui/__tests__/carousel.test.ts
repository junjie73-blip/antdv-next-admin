import { mount } from '@vue/test-utils';

import { describe, expect, it } from 'vitest';

import Carousel from '../src/components/carousel/Carousel.vue';

const items = [
  { title: '第一页' },
  { title: '第二页' },
  { title: '第三页' },
];

describe('carousel', () => {
  it('根节点 data 契约与 a11y role', () => {
    const wrapper = mount(Carousel, { props: { items } });
    expect(wrapper.find('[data-common-carousel]').exists()).toBe(true);
    expect(wrapper.find('[role="region"]').exists()).toBe(true);
    wrapper.unmount();
  });

  it('渲染所有条目', () => {
    const wrapper = mount(Carousel, { props: { items } });
    expect(wrapper.text()).toContain('第一页');
    expect(wrapper.text()).toContain('第二页');
    wrapper.unmount();
  });

  it('提供上一页/下一页控制按钮', () => {
    const wrapper = mount(Carousel, { props: { items } });
    expect(wrapper.find('[data-common-carousel-previous]').exists()).toBe(true);
    expect(wrapper.find('[data-common-carousel-next]').exists()).toBe(true);
    wrapper.unmount();
  });
});
