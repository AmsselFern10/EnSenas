export { CategoryFilterBar } from './components/CategoryFilterBar';
export { CategoryGridCard } from './components/CategoryGridCard';
export { CategoryIcon } from './components/CategoryIcon';
export { DictionaryHeader } from './components/DictionaryHeader';
export { EmptySearchState } from './components/EmptySearchState';
export { SearchInputBar } from './components/SearchInputBar';
export { SignCatalogCard } from './components/SignCatalogCard';
export {
  useDictionaryCatalog,
  type UseDictionaryCatalogOptions,
} from './hooks/useDictionaryCatalog';
export {
  buildCategoryMap,
  categorySupportsCamera,
  countSignsByCategory,
  DICTIONARY_FILTER_OPTIONS,
  type DictionaryFilterGroup,
  type DictionaryFilterOption,
  filterCategories,
  type FilterCategoriesInput,
  filterSigns,
  type FilterSignsInput,
  isValidDictionaryGroup,
  normalizeSearchText,
  shouldShowRedundantSubtitle,
} from './utils/searchSigns';
