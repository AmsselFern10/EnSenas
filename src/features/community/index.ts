export {
  copyTextToClipboard,
  createDefaultLocationProvider,
  DEFAULT_LOCATION_TIMEOUT_MS,
  type DeviceCoordinates,
  type LocationLookupResult,
  type LocationPermissionResolution,
  type LocationProvider,
  getCurrentLocationPermissionState,
  openDeviceSettingsSafe,
  openSafeExternalUrl,
  openSafeTelUrl,
  requestCurrentLocationOnce,
} from './adapters/deviceAdapters';
export { DIRECTORY_SOCIAL_ENRICHMENT } from './constants/directoryChannels';
export { CommunityPortalSelector } from './components/CommunityPortalSelector';
export { DirectoryInstitutionCard } from './components/DirectoryInstitutionCard';
export { DirectoryMapSectionView } from './components/DirectoryMapSectionView';
export {
  DirectoryTypeIcon,
  getDirectoryTypeColors,
} from './components/DirectoryTypeIcon';
export { DirectoryVectorMap } from './components/DirectoryVectorMap';
export { MapErrorBoundary } from './components/MapErrorBoundary';
export {
  type DirectoryNotice,
  DIRECTORY_SEARCH_DEBOUNCE_MS,
  useDirectoryMap,
  type UseDirectoryMapController,
} from './hooks/useDirectoryMap';
export {
  buildGoogleMapsDirectionsUrl,
  buildMapSpiderfyOffsets,
  buildTelUrlFromPhone,
  calculateHaversineKm,
  clampMapTransform,
  clusterNearbyMapPins,
  computeMapClusterFocus,
  MAP_CLUSTER_TARGET_SPREAD_PX,
  MAP_SPIDERFY_RADIUS_PX,
  type MapClusterFocusResult,
  type MapSpiderfyOffset,
  DIRECTORY_TYPE_FILTER_CHIPS,
  DIRECTORY_TYPE_LABELS,
  type DirectoryInstitutionExtended,
  type DirectoryInstitutionWithDistance,
  type DirectorySocialChannel,
  type DirectoryTypeFilter,
  escapePostgrestFilter,
  filterAndSortDirectoryEntries,
  type FilterDirectoryInput,
  type FilterDirectoryResult,
  formatApproxDistance,
  type GeoBounds,
  getDirectoryTypeLabel,
  getDynamicDepartmentOptions,
  isValidGeoCoordinate,
  isWithinNicaraguaBounds,
  MAP_CLUSTER_RADIUS_PX,
  MAP_MAX_ZOOM,
  MAP_MIN_ZOOM,
  MAP_PIN_HIT_SIZE,
  MAP_PIN_MIN_SEPARATION_PX,
  MAP_PROJECTION_PADDING,
  MAP_VIEWBOX_HEIGHT,
  MAP_VIEWBOX_WIDTH,
  MAP_ZOOM_STEP,
  type MapPinCluster,
  type MapTransform,
  NICARAGUA_BOUNDS,
  normalizeDirectoryText,
  type PositionedMapPin,
  type ProjectedMapPoint,
  projectGeoToMapPoint,
  sanitizeDirectoryEntries,
  sanitizeHttpsUrl,
  sanitizePhoneNumber,
  sanitizeSocialChannels,
  sanitizeTelUrl,
  separateNearbyMapPins,
  slugifyInstitutionName,
  type SocialChannelPlatform,
} from './utils/directoryMap';
export {
  COMMUNITY_PORTAL_SECTIONS,
  type CommunityPortalSectionDefinition,
  type CommunityPortalSectionKey,
  getCommunityPortalSection,
  resolveCommunitySectionParam,
} from './constants/communityPortal';
export {
  CULTURE_BASE_SECTIONS,
  getCultureSectionBySlug,
} from './constants/cultureSections';
export { CulturalQuizRunner } from './components/CulturalQuizRunner';
export { CulturalQuizStickyFooter } from './components/CulturalQuizStickyFooter';
export { CultureArticleMarkdown } from './components/CultureArticleMarkdown';
export { CultureKeyPointAccordion } from './components/CultureKeyPointAccordion';
export { CultureVisualModules } from './components/visuals/CultureVisualModules';
export {
  ANSNIC_TOP4_BARS,
  getWhoHearingRange,
  WHO_HEARING_RANGES,
} from './constants/cultureVisualData';
export { CultureTimeline } from './components/CultureTimeline';
export {
  CULTURE_ARTICLES_REFRESH_TTL_MS,
  type CultureArticlesState,
  type CultureSectionState,
  useCultureArticles,
  useResolvedCultureSection,
} from './hooks/useCultureContent';
export {
  type CulturalQuizController,
  useCulturalQuiz,
  type UseCulturalQuizOptions,
} from './hooks/useCulturalQuiz';
export { CommunityScreen, type CommunityScreenProps } from './screens/CommunityScreen';
export {
  CulturalQuizScreen,
  type CulturalQuizScreenProps,
} from './screens/CulturalQuizScreen';
export {
  CulturalSectionScreen,
  type CulturalSectionScreenProps,
} from './screens/CulturalSectionScreen';
export {
  ForumThreadDetailScreen,
  type ForumThreadDetailScreenProps,
} from './screens/ForumThreadDetailScreen';
export {
  ForumCommentCard,
  type ForumCommentCardProps,
} from './components/ForumCommentCard';
export { ForumCommentEditSheet } from './components/ForumCommentEditSheet';
export { ForumConfirmModal } from './components/ForumConfirmModal';
export { ForumGuestReadOnlyModal } from './components/ForumGuestReadOnlyModal';
export {
  ForumReplyDock,
  type ForumReplyDockProps,
} from './components/ForumReplyDock';
export { ForumReportModal } from './components/ForumReportModal';
export { ForumSectionView } from './components/ForumSectionView';
export { ForumThreadCard } from './components/ForumThreadCard';
export { ForumThreadFormSheet } from './components/ForumThreadFormSheet';
export { ForumVotePill } from './components/ForumVotePill';
export { TutorChatView } from './components/TutorChatView';
export { TutorFaqView } from './components/TutorFaqView';
export {
  resolveTutorFaqLink,
  type TutorFaqLinkKind,
  type TutorFaqLinkTarget,
} from './utils/tutorFaqLinks';
export { TutorResourcesLibraryView } from './components/TutorResourcesLibraryView';
export { TutorResourcesSectionView } from './components/TutorResourcesSectionView';
export {
  FALLBACK_FAQ,
  FALLBACK_RESOURCES,
  getTutorResourceSubtitle,
  isTutorResourceAvailableLocally,
  mapTutorCardsToReferences,
  resolveTutorSubtabParam,
  TUTOR_GUEST_LINE,
  TUTOR_GUEST_REPLY,
  TUTOR_INPUT_COUNTER_THRESHOLD,
  TUTOR_INPUT_MAX_LENGTH,
  TUTOR_INPUT_PLACEHOLDER,
  TUTOR_LOADING_LINE,
  TUTOR_OFFLINE_LINE,
  TUTOR_OFFLINE_REPLY,
  TUTOR_PRIVACY_LINE,
  TUTOR_RATE_LIMIT_REPLY,
  TUTOR_RESOURCE_UNAVAILABLE_MESSAGE,
  TUTOR_RESOURCES_TABS,
  TUTOR_SUGGESTIONS,
  TUTOR_SUPPORT_LINE,
  TUTOR_UNAVAILABLE_REPLY,
  type TutorDemoReply,
  type TutorReferenceCard,
  type TutorReferenceKind,
  type TutorResourcesTab,
  type TutorResourcesTabOption,
  type TutorSuggestion,
} from './constants/tutorResources';
export {
  type ResourceItemRuntimeState,
  type ResourceItemStatus,
  type ResourcePreviewItem,
  useCommunityResources,
} from './hooks/useCommunityResources';
export {
  buildEphemeralTutorHistory,
  useTutorChat,
  useTutorResourcesContent,
  type TutorChatController,
  type TutorChatMessage,
  type TutorResourcesContentState,
  type UseTutorChatOptions,
} from './hooks/useTutorResources';
export {
  type ForumActionResult,
  type ForumBannerNotice,
  type ForumCreateThreadResult,
  type ForumFeedController,
  useForumFeed,
} from './hooks/useForumFeed';
export {
  type ForumThreadDetailController,
  useForumThreadDetail,
} from './hooks/useForumThreadDetail';
export {
  FORUM_COMMENT_PAGE_SIZE,
  FORUM_MAX_CACHED_THREADS,
  FORUM_PAGE_SIZE,
  FORUM_THREAD_SELECT,
  type FetchForumCommentsOptions,
  type FetchForumThreadsOptions,
  type ForumCommentCursor,
  type ForumCommentsPageResult,
  type ForumThreadCursor,
  type ForumThreadsPageResult,
} from '@/data/repositories/communityRepository';
export {
  applyVoteTransition,
  buildCommentTree,
  buildForumSearchText,
  buildForumSearchIndex,
  canDeleteForumContent,
  canEditForumContent,
  canReplyToComment,
  canReportForumContent,
  checkPedagogicalLexicon,
  type CommentDraftValidationResult,
  type EditEligibilityReason,
  type EditEligibilityResult,
  evaluateForumReport,
  type FilterForumThreadsInput,
  filterForumThreads,
  FORUM_BODY_MAX_LENGTH,
  FORUM_BODY_MIN_LENGTH,
  FORUM_COMMENT_MAX_LENGTH,
  FORUM_COMMENT_MIN_LENGTH,
  FORUM_DATE_RANGE_OPTIONS,
  FORUM_EDIT_WINDOW_MS,
  FORUM_FILTER_CHIPS,
  FORUM_MAX_COMMENT_DEPTH,
  FORUM_REPORT_DETAIL_MAX_LENGTH,
  FORUM_REPORT_DETAIL_MIN_LENGTH,
  FORUM_REPORT_REASONS,
  FORUM_REPORT_THRESHOLD,
  FORUM_SEARCH_DEBOUNCE_MS,
  FORUM_SEARCH_QUERY_MAX_LENGTH,
  FORUM_SORT_OPTIONS,
  FORUM_TAG_DEFINITIONS,
  type DebouncedScheduler,
  createDebouncedScheduler,
  FORUM_TITLE_MAX_LENGTH,
  FORUM_TITLE_MIN_LENGTH,
  formatForumRelativeTime,
  type ForumCommentNode,
  type ForumDateRangeFilter,
  type ForumFilterableThread,
  type ForumHierarchicalComment,
  type ForumModerationItem,
  type ForumReportReasonDefinition,
  type ForumSortOrder,
  type ForumTagDefinition,
  type ForumTagFilter,
  getForumTagLabel,
  hasUnsafeForumLink,
  isContentVisibleToViewer,
  isValidForumStatus,
  isValidForumTag,
  normalizeForumSearchText,
  type ReportDetailValidationResult,
  type ReportEligibilityResult,
  type ReportEvaluationResult,
  resolveCommentDepth,
  resolveManaguaDateRangeBounds,
  sanitizeForumText,
  sanitizeSearchQueryInput,
  type ThreadDraftValidationResult,
  validateCommentDraft,
  validateReportDetail,
  validateThreadDraft,
  type VoteTransitionResult,
  wasForumContentEdited,
} from './utils/forumRules';
export type {
  CulturalQuizQuestion,
  CulturalQuizQuestionType,
  CultureArticleBlock,
  CultureInlineSpan,
  CultureKeyPoint,
  CultureSectionDefinition,
  CultureSectionIconKey,
} from './types';
export {
  buildCulturalQuizAttempt,
  buildQuizSignature,
  CULTURAL_QUIZ_ROUND_SIZE,
  CULTURAL_QUIZ_TYPE_LABELS,
  type BuildCulturalQuizAttemptInput,
  type CulturalQuizAction,
  type CulturalQuizAttempt,
  type CulturalQuizPhase,
  type CulturalQuizReducerState,
  culturalQuizReducer,
  evaluateQuizOption,
  INITIAL_CULTURAL_QUIZ_STATE,
  mergeQuizBank,
  normalizeQuizQuestions,
  type QuizAttemptOption,
  type QuizAttemptQuestion,
  type QuizOptionEvaluation,
} from './utils/culturalQuiz';
export {
  cleanEditorialInlineText,
  normalizeEditorialText,
  parseArticleBody,
  type ResolvedCultureSection,
  resolveAllCultureSections,
  resolveCultureSectionContent,
  resolveDynamicCultureArticle,
  sanitizeCultureCoverUrl,
} from './utils/cultureContent';
export {
  getCulturalQuizProgressStorageKey,
  sanitizeCulturalQuizProgress,
  type CulturalQuizEntry,
} from '@/data/repositories/practiceRepository';
