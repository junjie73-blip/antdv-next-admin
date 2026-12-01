/** 树选择的键值：与 antd 一致，数字与字符串都允许，比较时统一 String() */
export type TreeSelectKey = number | string;

/** 单值或多值；清空时单值为 undefined、多值为 [] */
export type TreeSelectValue = TreeSelectKey | TreeSelectKey[] | undefined;

export interface TreeSelectFieldNames {
  children?: string;
  key?: string;
  title?: string;
}

/** normalize 后的扁平化节点，供 reka TreeRoot 渲染 */
export interface TreeSelectNode {
  children: TreeSelectNode[];
  data: Record<string, any>;
  disabled: boolean;
  hasChildren: boolean;
  key: TreeSelectKey;
  title: string;
}

export interface TreeSelectProps {
  class?: string;
  /** 勾选模式，需配合 multiple */
  checkable?: boolean;
  clearable?: boolean;
  defaultExpandAll?: boolean;
  disabled?: boolean;
  fieldNames?: TreeSelectFieldNames;
  /** 多选时最多显示几个 tag，超出折叠为「等 N 项」 */
  maxTagCount?: number;
  modelValue?: TreeSelectValue;
  multiple?: boolean;
  placeholder?: string;
  showSearch?: boolean;
  treeData?: Record<string, any>[];
}

export interface TreeSelectEmits {
  'update:modelValue': [value: TreeSelectValue];
  change: [value: TreeSelectValue];
  search: [keyword: string];
}
