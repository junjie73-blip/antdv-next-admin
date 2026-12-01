/** 级联选择的键值：数字与字符串都允许，比较时统一 String() */
export type CascaderKey = number | string;

export interface CascaderOption {
  children?: CascaderOption[];
  disabled?: boolean;
  label: string;
  value: CascaderKey;
}

/** 搜索命中的一条叶子路径 */
export interface CascaderSearchResult {
  labels: string[];
  path: CascaderKey[];
}

export interface CascaderProps {
  /** 点击非叶子节点时是否也确认整条路径 */
  changeOnSelect?: boolean;
  class?: string;
  clearable?: boolean;
  disabled?: boolean;
  /** 路径数组，如 ['zhejiang', 'hangzhou'] */
  modelValue?: CascaderKey[];
  options?: CascaderOption[];
  placeholder?: string;
  /** 已选路径的分隔符 */
  separator?: string;
  showSearch?: boolean;
}

export interface CascaderEmits {
  'update:modelValue': [value: CascaderKey[]];
  change: [value: CascaderKey[]];
}
