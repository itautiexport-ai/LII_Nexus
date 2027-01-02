import { isGalleryLoadingPath } from "../../shared/components/LoadingSkeleton";
import { InitialPageLoad } from "../../shared/components/InitialPageLoad";
import { lazy, Suspense } from "react";
import { LoadStatus } from "../../shared/components/LoadStatus";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";






import LoginPage from "../../modules/auth/pages/LoginPage";
import ProtectedRoute from "../../shared/guards/ProtectedRoute";
import AdminLayout from "../../shared/components/AdminLayout";













































































































































































































import {
  AdministrativeMasterHubPage,
  HumanResourceMasterHubPage,
  CostingMasterHubPage,
  ShippingDispatchMasterHubPage,
  InventoryAndProcurementMasterHubPage,
} from "../../modules/admin/masterdata/pages/MasterDataSubHubPage";




















const FinishingRecipeListPage = lazy(() => import("../../modules/finishing/pages/FinishingRecipeListPage"));
const FinishingLibraryPage = lazy(() => import("../../modules/finishing/pages/FinishingLibraryPage"));
const AttendanceCalculatorPage = lazy(() => import("../../modules/hr/pages/AttendanceCalculatorPage"));
const AnnualTrainingPlannerPage = lazy(() => import("../../modules/hr/pages/AnnualTrainingPlannerPage"));
const DelegationHubPage = lazy(() => import("../../modules/officeperf/delegation/pages/DelegationHubPage"));
const UsersPage = lazy(() => import("../../modules/admin/users/pages/UsersPage"));
const RolesPage = lazy(() => import("../../modules/admin/roles/pages/RolesPage"));
const PermissionsPage = lazy(() => import("../../modules/admin/permissions/pages/PermissionsPage"));
const DepartmentsPage = lazy(() => import("../../modules/admin/organization/departments/pages/DepartmentsPage"));
const KraPage = lazy(() => import("../../modules/hr/pages/KraPage"));
const DesignationsPage = lazy(() => import("../../modules/admin/organization/designations/pages/DesignationsPage"));
const EmployeesPage = lazy(() => import("../../modules/admin/organization/employees/pages/EmployeesPage"));
const GoalsPage = lazy(() => import("../../modules/performance/pages/GoalsPage"));
const ReviewsPage = lazy(() => import("../../modules/performance/pages/ReviewsPage"));
const ProductionLinesPage = lazy(() => import("../../modules/admin/factory/productionLines/pages/ProductionLinesPage"));
const ShiftsPage = lazy(() => import("../../modules/admin/factory/shifts/pages/ShiftsPage"));
const ProductionEntryPage = lazy(() => import("../../modules/factory/pages/ProductionEntryPage"));
const WoodTypesPage = lazy(() => import("../../modules/admin/masterdata/pages/WoodTypesPage"));
const FactoriesPage = lazy(() => import("../../modules/admin/masterdata/pages/FactoriesPage"));
const WoodThicknessPricesPage = lazy(() => import("../../modules/admin/masterdata/pages/WoodThicknessPricesPage"));
const MetalPricesPage = lazy(() => import("../../modules/admin/masterdata/pages/MetalPricesPage"));
const HardwareAccessoriesPage = lazy(() => import("../../modules/admin/masterdata/pages/HardwareAccessoriesPage"));
const WoodPartNamesPage = lazy(() => import("../../modules/admin/masterdata/pages/WoodPartNamesPage"));
const AdditionalCostsPage = lazy(() => import("../../modules/admin/masterdata/pages/AdditionalCostsPage"));
const MdfPricesPage = lazy(() => import("../../modules/admin/masterdata/pages/MdfPricesPage"));
const CurrencyRatesMasterPage = lazy(() => import("../../modules/admin/masterdata/pages/CurrencyRatesMasterPage"));
const PrioritiesPage = lazy(() => import("../../modules/admin/masterdata/pages/PrioritiesPage"));
const PptThemesMasterPage = lazy(() => import("../../modules/admin/masterdata/pages/PptThemesMasterPage"));
const MachinesProductsPage = lazy(() => import("../../modules/documents/pages/MachinesProductsPage"));
const MyProductionPage = lazy(() => import("../../modules/factory/pages/MyProductionPage"));
const WorkflowListPage = lazy(() => import("../../modules/workflow/pages/WorkflowListPage"));
const WorkflowEditorPage = lazy(() => import("../../modules/workflow/pages/WorkflowEditorPage"));
const FlowchartRunsPage = lazy(() => import("../../modules/officeperf/flowchart/pages/FlowchartRunsPage"));
const FlowchartRunDetailPage = lazy(() => import("../../modules/officeperf/flowchart/pages/FlowchartRunDetailPage"));
const ChecklistTemplatesPage = lazy(() => import("../../modules/officeperf/checklist/pages/ChecklistTemplatesPage"));
const MyChecklistPage = lazy(() => import("../../modules/officeperf/checklist/pages/MyChecklistPage"));
const DelegationPage = lazy(() => import("../../modules/officeperf/delegation/pages/DelegationPage"));
const AddDelegationPage = lazy(() => import("../../modules/officeperf/delegation/pages/AddDelegationPage"));
const DashboardPage = lazy(() => import("../../modules/officeperf/dashboard/pages/DashboardPage"));
const ContractorsPage = lazy(() => import("../../modules/admin/factory/contractors/pages/ContractorsPage"));
const FactoryEntryFormPage = lazy(() => import("../../modules/factory/pages/FactoryEntryFormPage"));
const FactoryEntriesPage = lazy(() => import("../../modules/factory/pages/FactoryEntriesPage"));
const KpiDefinitionsPage = lazy(() => import("../../modules/scoring/pages/KpiDefinitionsPage"));
const MyScorePage = lazy(() => import("../../modules/scoring/pages/MyScorePage"));
const RankingsPage = lazy(() => import("../../modules/scoring/pages/RankingsPage"));
const CommandCenterPage = lazy(() => import("../../modules/commandcenter/pages/CommandCenterPage"));
const LeadsListPage = lazy(() => import("../../modules/crm/pages/LeadsListPage"));
const LeadCommandCenterPage = lazy(() => import("../../modules/crm/pages/LeadCommandCenterPage"));
const LeadFormPage = lazy(() => import("../../modules/crm/pages/LeadFormPage"));
const LeadSnapPage = lazy(() => import("../../modules/crm/pages/LeadSnapPage"));
const LaxmiCrmViewerPage = lazy(() => import("../../modules/crm/pages/LaxmiCrmViewerPage"));
const LeadDetailPage = lazy(() => import("../../modules/crm/pages/LeadDetailPage"));
const CrmDashboardsPage = lazy(() => import("../../modules/crm/pages/CrmDashboardsPage"));
const QuotationsListPage = lazy(() => import("../../modules/crm/pages/QuotationsListPage"));
const QuotationFormPage = lazy(() => import("../../modules/crm/pages/QuotationFormPage"));
const ComplaintsListPage = lazy(() => import("../../modules/crm/pages/ComplaintsListPage"));
const ComplaintFormPage = lazy(() => import("../../modules/crm/pages/ComplaintFormPage"));
const ComplaintDetailPage = lazy(() => import("../../modules/crm/pages/ComplaintDetailPage"));
const InvestigationListPage = lazy(() => import("../../modules/crm/pages/InvestigationListPage"));
const InvestigationFormPage = lazy(() => import("../../modules/crm/pages/InvestigationFormPage"));
const CapaListPage = lazy(() => import("../../modules/crm/pages/CapaListPage"));
const CapaFormPage = lazy(() => import("../../modules/crm/pages/CapaFormPage"));
const CreateBuyerPage = lazy(() => import("../../modules/crm/pages/CreateBuyerPage"));
const BuyerDirectoryPage = lazy(() => import("../../modules/crm/pages/BuyerDirectoryPage"));
const CostingHubPage = lazy(() => import("../../modules/costing/pages/CostingHubPage"));
const CostingDashboardPage = lazy(() => import("../../modules/costing/pages/CostingDashboardPage"));
const CostEstimationsListPage = lazy(() => import("../../modules/costing/pages/CostEstimationsListPage"));
const CostEstimationFormPage = lazy(() => import("../../modules/costing/pages/CostEstimationFormPage"));
const CostEstimationDetailPage = lazy(() => import("../../modules/costing/pages/CostEstimationDetailPage"));
const CostRatesMasterPage = lazy(() => import("../../modules/costing/pages/CostRatesMasterPage"));
const CostingRequestCenterPage = lazy(() => import("../../modules/costing/pages/CostingRequestCenterPage"));
const CostingRequestsProductsPage = lazy(() => import("../../modules/costing/pages/CostingRequestsProductsPage"));
const CostingRequestsBunchesPage = lazy(() => import("../../modules/costing/pages/CostingRequestsBunchesPage"));
const CostingTrackerPage = lazy(() => import("../../modules/costing/pages/CostingTrackerPage"));
const BuyerQuotesHistoryPage = lazy(() => import("../../modules/costing/pages/BuyerQuotesHistoryPage"));
const BuyersPage = lazy(() => import("../../modules/admin/masterdata/pages/BuyersPage"));
const UomsPage = lazy(() => import("../../modules/admin/masterdata/pages/UomsPage"));
const FinishCodesPage = lazy(() => import("../../modules/admin/masterdata/pages/FinishCodesPage"));
const HodsPage = lazy(() => import("../../modules/admin/masterdata/pages/HodsPage"));
const QcNamesPage = lazy(() => import("../../modules/admin/masterdata/pages/QcNamesPage"));
const MerchantsPage = lazy(() => import("../../modules/admin/masterdata/pages/MerchantsPage"));
const ModuleWeightsPage = lazy(() => import("../../modules/admin/masterdata/pages/ModuleWeightsPage"));
const NotificationCenterPage = lazy(() => import("../../modules/notifications/pages/NotificationCenterPage"));
const NotificationTemplatesPage = lazy(() => import("../../modules/notifications/pages/NotificationTemplatesPage"));
const EscalationRulesPage = lazy(() => import("../../modules/notifications/pages/EscalationRulesPage"));
const ReportsHubPage = lazy(() => import("../../modules/reports/pages/ReportsHubPage"));
const OfficeEmReportPage = lazy(() => import("../../modules/reports/pages/OfficeEmReportPage"));
const ProductionEmReportPage = lazy(() => import("../../modules/reports/pages/ProductionEmReportPage"));
const EmListReportPage = lazy(() => import("../../modules/reports/pages/EmListReportPage"));
const ScheduledReportsPage = lazy(() => import("../../modules/reports/pages/ScheduledReportsPage"));
const MisScoreReportPage = lazy(() => import("../../modules/reports/pages/MisScoreReportPage"));
const CumulativeScoreCardsPage = lazy(() => import("../../modules/reports/pages/CumulativeScoreCardsPage"));
const AppraisalIndexPage = lazy(() => import("../../modules/reports/pages/AppraisalIndexPage"));
const DashboardWidgetsPage = lazy(() => import("../../modules/reports/pages/DashboardWidgetsPage"));
const DailyProductionReportPage = lazy(() => import("../../modules/reports/pages/DailyProductionReportPage"));
const DetailedProductionReportPage = lazy(() => import("../../modules/reports/pages/DetailedProductionReportPage"));
const DailyReportPage = lazy(() => import("../../modules/reports/pages/DailyReportPage"));
const MyBehaviourPage = lazy(() => import("../../modules/behaviour/pages/MyBehaviourPage"));
const BehaviourAnalyticsPage = lazy(() => import("../../modules/behaviour/pages/BehaviourAnalyticsPage"));
const BehaviourHealthPage = lazy(() => import("../../modules/behaviour/pages/BehaviourHealthPage"));
const InsightsPage = lazy(() => import("../../modules/behaviour/pages/InsightsPage"));
const ManagerFeedbackPage = lazy(() => import("../../modules/behaviour/pages/ManagerFeedbackPage"));
const BehaviourComponentsPage = lazy(() => import("../../modules/behaviour/pages/BehaviourComponentsPage"));
const MeetingsListPage = lazy(() => import("../../modules/meetings/pages/MeetingsListPage"));
const MeetingFormPage = lazy(() => import("../../modules/meetings/pages/MeetingFormPage"));
const MeetingDetailPage = lazy(() => import("../../modules/meetings/pages/MeetingDetailPage"));
const MeetingDashboardPage = lazy(() => import("../../modules/meetings/pages/MeetingDashboardPage"));
const DocumentsListPage = lazy(() => import("../../modules/documents/pages/DocumentsListPage"));
const DocumentFormPage = lazy(() => import("../../modules/documents/pages/DocumentFormPage"));
const OrderInHandFormPage = lazy(() => import("../../modules/ordermanagement/pages/OrderInHandFormPage"));
const ListOfOrdersPage = lazy(() => import("../../modules/ordermanagement/pages/ListOfOrdersPage"));
const OrderFlowPage = lazy(() => import("../../modules/ordermanagement/pages/OrderFlowPage"));
const ProductionPlanningPage = lazy(() => import("../../modules/productionplanning/pages/ProductionPlanningPage"));
const ProductionPlanningOrdersListPage = lazy(() => import("../../modules/productionplanning/pages/ProductionPlanningOrdersListPage"));
const OrdersInHandListPage = lazy(() => import("../../modules/ordermanagement/pages/OrdersInHandListPage"));
const OrdersInHandSummaryPage = lazy(() => import("../../modules/ordermanagement/pages/OrdersInHandSummaryPage"));
const BuyerDashboardPage = lazy(() => import("../../modules/ordermanagement/pages/BuyerDashboardPage"));
const DocumentDetailPage = lazy(() => import("../../modules/documents/pages/DocumentDetailPage"));
const BuyerCartonOrderFormPage = lazy(() => import("../../modules/ordermanagement/pages/BuyerCartonOrderFormPage"));
const KpiEngineDefinitionsPage = lazy(() => import("../../modules/kpiengine/pages/KpiDefinitionsPage"));
const KpiDetailPage = lazy(() => import("../../modules/kpiengine/pages/KpiDetailPage"));
const KpiEngineDashboardPage = lazy(() => import("../../modules/kpiengine/pages/KpiEngineDashboardPage"));
const KpiEngineScoresPage = lazy(() => import("../../modules/kpiengine/pages/KpiEngineScoresPage"));
const DprEntryPage = lazy(() => import("../../modules/dpr/pages/DprEntryPage"));
const ChecklistHubPage = lazy(() => import("../../modules/checklist/pages/ChecklistHubPage"));
const FmsHubPage = lazy(() => import("../../modules/fms/pages/FmsHubPage"));
const AddHelpTicketPage = lazy(() => import("../../modules/admin/helptickets/pages/AddHelpTicketPage"));
const HelpTicketsListPage = lazy(() => import("../../modules/admin/helptickets/pages/HelpTicketsListPage"));
const MachineTargetsPage = lazy(() => import("../../modules/admin/masterdata/pages/MachineTargetsPage"));
const AddMachineEfficiencyPage = lazy(() => import("../../modules/admin/machineefficiency/pages/AddMachineEfficiencyPage"));
const ListMachineEfficiencyPage = lazy(() => import("../../modules/admin/machineefficiency/pages/ListMachineEfficiencyPage"));
const ModuleLandingPage = lazy(() => import("../../shared/pages/ModuleLandingPage"));
const MaterialInwardFormPage = lazy(() => import("../../modules/material-inward/pages/MaterialInwardFormPage"));
const MaterialInwardListPage = lazy(() => import("../../modules/material-inward/pages/MaterialInwardListPage"));
const ProductionProgressPage = lazy(() => import("../../modules/manufacturing/pages/ProductionProgressPage"));
const ProductionPlanningSheetPage = lazy(() => import("../../modules/manufacturing/pages/ProductionPlanningSheetPage"));
const NewProductionPlanningSheetPage = lazy(() => import("../../modules/manufacturing/pages/NewProductionPlanningSheetPage"));
const WhatsAppIntegrationPage = lazy(() => import("../../modules/admin/whatsapp/pages/WhatsAppIntegrationPage"));
const IqcInspectionPage = lazy(() => import("../../modules/qms/pages/IqcInspectionPage"));
const QmsDashboardPage = lazy(() => import("../../modules/qms/pages/QmsDashboardPage"));
const QmsInspectionsPage = lazy(() => import("../../modules/qms/pages/QmsInspectionsPage"));
const QmsNcrPage = lazy(() => import("../../modules/qms/pages/QmsNcrPage"));
const QmsCapaPage = lazy(() => import("../../modules/qms/pages/QmsCapaPage"));
const QmsAuditsPage = lazy(() => import("../../modules/qms/pages/QmsAuditsPage"));
const QmsStandardsPage = lazy(() => import("../../modules/qms/pages/QmsStandardsPage"));
const HodEvaluationPage = lazy(() => import("../../modules/performance-evaluation/pages/HodEvaluationPage"));
const HrEvaluationPage = lazy(() => import("../../modules/performance-evaluation/pages/HrEvaluationPage"));
const EmployeeScorePage = lazy(() => import("../../modules/performance-evaluation/pages/EmployeeScorePage"));
const EvaluationsListPage = lazy(() => import("../../modules/performance-evaluation/pages/EvaluationsListPage"));
const HomePage = lazy(() => import("../../modules/dashboard/pages/HomePage"));
const DocumentLibraryPage = lazy(() => import("../../modules/resourcescenter/pages/DocumentLibraryPage"));
const FactoryDocumentsPage = lazy(() => import("../../modules/resourcescenter/pages/FactoryDocumentsPage"));
const ImportantUrlsPage = lazy(() => import("../../modules/resourcescenter/pages/ImportantUrlsPage"));
const SopsPage = lazy(() => import("../../modules/resourcescenter/pages/SopsPage"));
const PoliciesPage = lazy(() => import("../../modules/resourcescenter/pages/PoliciesPage"));
const FormsPage = lazy(() => import("../../modules/resourcescenter/pages/FormsPage"));
const TemplatesPage = lazy(() => import("../../modules/resourcescenter/pages/TemplatesPage"));
const ManualsPage = lazy(() => import("../../modules/resourcescenter/pages/ManualsPage"));
const FormatsLibraryPage = lazy(() => import("../../modules/resourcescenter/pages/FormatsLibraryPage"));
const SourcewizProductFormPage = lazy(() => import("../../modules/sourcewiz/pages/SourcewizProductFormPage"));
const SourcewizProductsPage = lazy(() => import("../../modules/sourcewiz/pages/SourcewizProductsPage"));
const SourcewizManageProductsPage = lazy(() => import("../../modules/sourcewiz/pages/SourcewizManageProductsPage"));
const SourcewizProductDetailPage = lazy(() => import("../../modules/sourcewiz/pages/SourcewizProductDetailPage"));
const SourcewizCreateCataloguePage = lazy(() => import("../../modules/sourcewiz/pages/SourcewizCreateCataloguePage"));
const SourcewizCatalogueHistoryPage = lazy(() => import("../../modules/sourcewiz/pages/SourcewizCatalogueHistoryPage"));
const SourcewizEditCataloguePage = lazy(() => import("../../modules/sourcewiz/pages/SourcewizEditCataloguePage"));
const SourcewizDashboardPage = lazy(() => import("../../modules/sourcewiz/pages/SourcewizDashboardPage"));
const SourcewizHubPage = lazy(() => import("../../modules/sourcewiz/pages/SourcewizHubPage"));
const SourcewizQuotationsPage = lazy(() => import("../../modules/sourcewiz/pages/SourcewizQuotationsPage"));
const SourcewizRfqsPage = lazy(() => import("../../modules/sourcewiz/pages/SourcewizRfqsPage"));
const SourcewizCataloguePreviewPage = lazy(() => import("../../modules/sourcewiz/pages/SourcewizCataloguePreviewPage"));
const SharedDeckViewerPage = lazy(() => import("../../modules/sourcewiz/pages/SharedDeckViewerPage"));
const NoticesPage = lazy(() => import("../../modules/hr/pages/NoticesPage"));
const WeeklyPayrollPage = lazy(() => import("../../modules/hr/pages/WeeklyPayrollPage"));
const MonthlySalarySheetPage = lazy(() => import("../../modules/hr/pages/MonthlySalarySheetPage"));
const SecurityNightFormPage = lazy(() => import("../../modules/hr/pages/SecurityNightFormPage"));
const SecurityNightLogHistoryPage = lazy(() => import("../../modules/hr/pages/SecurityNightLogHistoryPage"));
const VisitorEntryPage = lazy(() => import("../../modules/hr/pages/VisitorEntryPage"));
const VisitorEntryHistoryPage = lazy(() => import("../../modules/hr/pages/VisitorEntryHistoryPage"));
const VehicleRequirementFormPage = lazy(() => import("../../modules/hr/pages/VehicleRequirementFormPage"));
const VehicleRequestHistoryPage = lazy(() => import("../../modules/hr/pages/VehicleRequestHistoryPage"));
const DriverRoutePlanningPage = lazy(() => import("../../modules/hr/pages/DriverRoutePlanningPage"));
const RecruitmentInductionPage = lazy(() => import("../../modules/hr/pages/RecruitmentInductionPage"));
const JobRequisitionListPage = lazy(() => import("../../modules/hr/pages/JobRequisitionListPage"));
const CandidateAssessmentPage = lazy(() => import("../../modules/hr/pages/CandidateAssessmentPage"));
const AssessmentResultListPage = lazy(() => import("../../modules/hr/pages/AssessmentResultListPage"));
const EmployeeInductionCompletionPage = lazy(() => import("../../modules/hr/pages/EmployeeInductionCompletionPage"));
const EmployeeInductionCompletionListPage = lazy(() => import("../../modules/hr/pages/EmployeeInductionCompletionListPage"));
const EmployeeAssetManagementPage = lazy(() => import("../../modules/hr/pages/EmployeeAssetManagementPage"));
const EmployeeSeparationSettlementPage = lazy(() => import("../../modules/hr/pages/EmployeeSeparationSettlementPage"));
const TaskCenterDashboardPage = lazy(() => import("../../modules/taskcenter/pages/TaskCenterDashboardPage"));
const MaintenanceDashboardPage = lazy(() => import("../../modules/maintenance/pages/MaintenanceDashboardPage"));
const WorkOrdersPage = lazy(() => import("../../modules/maintenance/pages/WorkOrdersPage"));
const PreventiveMaintenancePage = lazy(() => import("../../modules/maintenance/pages/PreventiveMaintenancePage"));
const EquipmentAssetsPage = lazy(() => import("../../modules/maintenance/pages/EquipmentAssetsPage"));
const BreakdownLogsPage = lazy(() => import("../../modules/maintenance/pages/BreakdownLogsPage"));
const SparePartsPage = lazy(() => import("../../modules/maintenance/pages/SparePartsPage"));
const MachineDetailsPage = lazy(() => import("../../modules/maintenance/pages/MachineDetailsPage"));
const MachineMaintenanceDetailsPage = lazy(() => import("../../modules/maintenance/pages/MachineMaintenanceDetailsPage"));
const MachineBreakdownDetailsPage = lazy(() => import("../../modules/maintenance/pages/MachineBreakdownDetailsPage"));
const AmcManagementPage = lazy(() => import("../../modules/maintenance/pages/AmcManagementPage"));
const MaintenanceChecklistPage = lazy(() => import("../../modules/maintenance/pages/MaintenanceChecklistPage"));
const JarvisAssistantPage = lazy(() => import("../../modules/jarvis/pages/JarvisAssistantPage"));

const FinishingRecipePage = lazy(() => import("../../modules/finishing/pages/FinishingRecipePage").then(module => ({ default: module.FinishingRecipePage })));
const UserDelegationPage = lazy(() => import("../../modules/userdashboard/pages/UserDelegationPage").then(module => ({ default: module.UserDelegationPage })));
const UserChecklistPage = lazy(() => import("../../modules/userdashboard/pages/UserChecklistPage").then(module => ({ default: module.UserChecklistPage })));
const UserFmsPage = lazy(() => import("../../modules/userdashboard/pages/UserFmsPage").then(module => ({ default: module.UserFmsPage })));
const MyFmsPage = lazy(() => import("../../modules/fms/pages/MyFmsPage").then(module => ({ default: module.MyFmsPage })));
const AddChecklistPage = lazy(() => import("../../modules/checklist/pages/AddChecklistPage").then(module => ({ default: module.AddChecklistPage })));
const ListChecklistPage = lazy(() => import("../../modules/checklist/pages/ListChecklistPage").then(module => ({ default: module.ListChecklistPage })));
const AddFmsManagerPage = lazy(() => import("../../modules/fms/pages/AddFmsManagerPage").then(module => ({ default: module.AddFmsManagerPage })));
const ListFmsManagerPage = lazy(() => import("../../modules/fms/pages/ListFmsManagerPage").then(module => ({ default: module.ListFmsManagerPage })));
const ManageFmsStepsPage = lazy(() => import("../../modules/fms/pages/ManageFmsStepsPage").then(module => ({ default: module.ManageFmsStepsPage })));
const FmsGridViewPage = lazy(() => import("../../modules/fms/pages/FmsGridViewPage").then(module => ({ default: module.FmsGridViewPage })));
const FmsFormsHubPage = lazy(() => import("../../modules/fms/pages/FmsFormsHubPage").then(module => ({ default: module.FmsFormsHubPage })));
const FmsFillListPage = lazy(() => import("../../modules/fms/pages/FmsFillListPage").then(module => ({ default: module.FmsFillListPage })));
const FmsFillPage = lazy(() => import("../../modules/fms/pages/FmsFillPage").then(module => ({ default: module.FmsFillPage })));
const FmsManagerPage = lazy(() => import("../../modules/fms/pages/FmsManagerPage").then(module => ({ default: module.FmsManagerPage })));
const MasterDataHubPage = lazy(() => import("../../modules/admin/masterdata/pages/MasterDataHubPage").then(module => ({ default: module.MasterDataHubPage })));
const MachineEfficiencyHubPage = lazy(() => import("../../modules/admin/machineefficiency/pages/MachineEfficiencyHubPage").then(module => ({ default: module.MachineEfficiencyHubPage })));
const QuotationsHubPage = lazy(() => import("../../modules/crm/pages/QuotationsHubPage").then(module => ({ default: module.QuotationsHubPage })));
const ComplaintsHubPage = lazy(() => import("../../modules/crm/pages/ComplaintsHubPage").then(module => ({ default: module.ComplaintsHubPage })));
const HelpTicketHubPage = lazy(() => import("../../modules/admin/helptickets/pages/HelpTicketHubPage").then(module => ({ default: module.HelpTicketHubPage })));
const ProductionReportHubPage = lazy(() => import("../../modules/reports/pages/ProductionReportHubPage").then(module => ({ default: module.ProductionReportHubPage })));

const ManpowerDetailsPage = lazy(() => import("../../modules/hr/pages/ManpowerDetailsPage"));
const LiveManufacturingPage = lazy(() => import("../../modules/manufacturing/pages/LiveManufacturingPage"));
const SourcewizListProductsPage = lazy(() => import("../../modules/sourcewiz/pages/SourcewizListProductsPage"));
const ShippingDispatchDashboardPage = lazy(() => import("../../modules/shippingdispatch/pages/ShippingDispatchDashboardPage"));
const ShippingDocumentationPage = lazy(() => import("../../modules/shippingdispatch/pages/ShippingDocumentationPage"));
const ShippingInvoicePage = lazy(() => import("../../modules/shippingdispatch/pages/ShippingInvoicePage"));
const ShippingInvoiceEditorPage = lazy(() => import("../../modules/shippingdispatch/pages/ShippingInvoiceEditorPage"));
const ShippingStuffingSheetPage = lazy(() => import("../../modules/shippingdispatch/pages/ShippingStuffingSheetPage"));
const ShippingInstructionPage = lazy(() => import("../../modules/shippingdispatch/pages/ShippingInstructionPage"));
const ShippingVgmPage = lazy(() => import("../../modules/shippingdispatch/pages/ShippingVgmPage"));
const InvoiceFormatsPage = lazy(() => import("../../modules/admin/masterdata/pages/InvoiceFormatsPage"));
const AuthorizedSignatoryPage = lazy(() => import("../../modules/admin/masterdata/pages/AuthorizedSignatoryPage"));
const DirectorsDashboardView = lazy(() => import("../../modules/dashboard/components/DirectorsDashboardView"));

const SalariesPage = lazy(() => import("../../modules/hr/pages/SalariesPage"));
const SalaryRecordsPage = lazy(() => import("../../modules/hr/pages/SalaryRecordsPage"));
const SamplingRequestPage = lazy(() => import("../../modules/production/pages/SamplingRequestPage"));
const ListSamplesPage = lazy(() => import("../../modules/production/pages/ListSamplesPage"));
const SamplingTrackerPage = lazy(() => import("../../modules/production/pages/SamplingTrackerPage"));
const AddBuyerPage = lazy(() => import("../../modules/buyercreation/pages/AddBuyerPage"));
const ListBuyersPage = lazy(() => import("../../modules/buyercreation/pages/ListBuyersPage"));
const EmProductionReportPage = lazy(() => import("../../modules/reports/pages/EmProductionReportPage"));

const PpicPage = lazy(() => import("../../modules/production/pages/PpicPage"));
const PpicBomPage = lazy(() => import("../../modules/production/pages/PpicBomPage"));
const PpicMaterialPlanningPage = lazy(() => import("../../modules/production/pages/PpicMaterialPlanningPage"));
const PpicJobOrderPlanningPage = lazy(() => import("../../modules/production/pages/PpicJobOrderPlanningPage"));
const PpicJobOrderPage = lazy(() => import("../../modules/production/pages/PpicJobOrderPage"));
const PurchaseIndentPage = lazy(() => import("../../modules/purchase/pages/PurchaseIndentPage"));
const ListOfIndentsPage = lazy(() => import("../../modules/purchase/pages/ListOfIndentsPage"));
const PurchasePoCreationPage = lazy(() => import("../../modules/purchase/pages/PurchasePoCreationPage"));
const ItemCreationPage = lazy(() => import("../../modules/purchase/pages/ItemCreationPage"));
const ListItemsPage = lazy(() => import("../../modules/purchase/pages/ListItemsPage"));
const InventoryStockListPage = lazy(() => import("../../modules/inventory/pages/InventoryStockListPage"));
const BarcodeReadingPage = lazy(() => import("../../modules/store/pages/BarcodeReadingPage"));
const ScanLabelPage = lazy(() => import("../../modules/store/pages/ScanLabelPage"));
const ProductTechnicalLibraryPage = lazy(() => import("../../modules/sourcewiz/pages/ProductTechnicalLibraryPage"));
const MaterialIssuePage = lazy(() => import("../../modules/store/pages/MaterialIssuePage"));
const InventoryForIndentPage = lazy(() => import("../../modules/inventory/pages/InventoryForIndentPage"));
const InventoryDebitNotePage = lazy(() => import("../../modules/inventory/pages/InventoryDebitNotePage"));
const StoreCreationMasterPage = lazy(() => import("../../modules/admin/masterdata/pages/InventoryProcurementMastersPage").then(m => ({default:m.StoreCreationMasterPage})));
const GroupCreationMasterPage = lazy(() => import("../../modules/admin/masterdata/pages/InventoryProcurementMastersPage").then(m => ({default:m.GroupCreationMasterPage})));
const SubGroupMasterPage = lazy(() => import("../../modules/admin/masterdata/pages/InventoryProcurementMastersPage").then(m => ({default:m.SubGroupMasterPage})));
const ContractorNameMasterPage = lazy(() => import("../../modules/admin/masterdata/pages/InventoryProcurementMastersPage").then(m => ({default:m.ContractorNameMasterPage})));
const CompanyManpowerMasterPage = lazy(() => import("../../modules/admin/masterdata/pages/InventoryProcurementMastersPage").then(m => ({default:m.CompanyManpowerMasterPage})));
const SupplierMasterPage = lazy(() => import("../../modules/admin/masterdata/pages/InventoryProcurementMastersPage").then(m => ({default:m.SupplierMasterPage})));
const ListSuppliersPage = lazy(() => import("../../modules/admin/masterdata/pages/InventoryProcurementMastersPage").then(m => ({default:m.ListSuppliersPage})));
const VendorMasterPage = lazy(() => import("../../modules/admin/masterdata/pages/InventoryProcurementMastersPage").then(m => ({default:m.VendorMasterPage})));
const ListVendorsPage = lazy(() => import("../../modules/admin/masterdata/pages/InventoryProcurementMastersPage").then(m => ({default:m.ListVendorsPage})));
const ListOfPoPage = lazy(() => import("../../modules/purchase/pages/PurchasePoCreationPage").then(m => ({default:m.ListOfPoPage})));

export default function AppRouter() {
  const loadingLocation = useLocation();
  return (
    <Suspense fallback={<LoadStatus loading skeleton={isGalleryLoadingPath(loadingLocation.pathname)} label="Loading page…" />}><InitialPageLoad key={loadingLocation.pathname} path={loadingLocation.pathname} disabled={loadingLocation.pathname.startsWith("/admin")}><Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/view-deck/:token" element={<SharedDeckViewerPage />} />
      <Route path="/catalogue/:token" element={<SharedDeckViewerPage />} />
      <Route path="/catalogue-preview/:id" element={<SourcewizCataloguePreviewPage />} />

      <Route element={<ProtectedRoute />}>
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<HomePage />} />
          <Route path="jarvis" element={<JarvisAssistantPage />} />
          <Route path="resource-center/document-library" element={<DocumentLibraryPage />} />
          <Route path="resource-center/factory-documents" element={<FactoryDocumentsPage />} />
          <Route path="resource-center/important-urls" element={<ImportantUrlsPage />} />
          <Route path="resource-center/sops" element={<SopsPage />} />
          <Route path="resource-center/policies" element={<PoliciesPage />} />
          <Route path="resource-center/forms" element={<FormsPage />} />
          <Route path="resource-center/templates" element={<TemplatesPage />} />
          <Route path="resource-center/manuals" element={<ManualsPage />} />
          <Route path="resource-center/formats-library" element={<FormatsLibraryPage />} />
          <Route path="formats-library" element={<FormatsLibraryPage />} />
          <Route path="modules/:moduleKey" element={<ModuleLandingPage />} />
          <Route path="finishing-recipe" element={<FinishingRecipePage />} />
          <Route path="finishing-recipe-list" element={<FinishingRecipeListPage />} />
          <Route path="finishing-library" element={<FinishingLibraryPage />} />
          <Route path="users" element={<UsersPage />} />
          <Route path="permissions" element={<PermissionsPage />} />
          <Route path="whatsapp" element={<WhatsAppIntegrationPage />} />
          <Route path="roles" element={<RolesPage />} />
          <Route path="departments" element={<DepartmentsPage />} />
          <Route path="designations" element={<DesignationsPage />} />
          <Route path="employees" element={<EmployeesPage />} />
          <Route path="my-goals" element={<GoalsPage />} />
          <Route path="my-reviews" element={<ReviewsPage />} />
          {/* Master Data */}
          <Route path="master-data" element={<MasterDataHubPage />} />
          <Route path="master-data/administrative" element={<AdministrativeMasterHubPage />} />
          <Route path="master-data/human-resource" element={<HumanResourceMasterHubPage />} />
          <Route path="master-data/costing" element={<CostingMasterHubPage />} />
          <Route path="master-data/shipping-dispatch" element={<ShippingDispatchMasterHubPage />} />
          <Route path="master-data/inventory-procurement" element={<InventoryAndProcurementMasterHubPage />} />
          <Route path="master-data/inventory-procurement/stores" element={<StoreCreationMasterPage />} />
          <Route path="master-data/inventory-procurement/groups" element={<GroupCreationMasterPage />} />
          <Route path="master-data/inventory-procurement/sub-groups" element={<SubGroupMasterPage />} />
          <Route path="master-data/inventory-procurement/suppliers" element={<SupplierMasterPage />} />
          <Route path="master-data/inventory-procurement/vendors" element={<VendorMasterPage />} />
          <Route path="business-partner/suppliers/add" element={<SupplierMasterPage />} />
          <Route path="business-partner/suppliers/edit/:id" element={<SupplierMasterPage />} />
          <Route path="business-partner/suppliers/list" element={<ListSuppliersPage />} />
          <Route path="business-partner/vendors/add" element={<VendorMasterPage />} />
          <Route path="business-partner/vendors/edit/:id" element={<VendorMasterPage />} />
          <Route path="business-partner/vendors/list" element={<ListVendorsPage />} />
          <Route path="master-data/contractors" element={<ContractorNameMasterPage />} />
          <Route path="master-data/company-manpower" element={<CompanyManpowerMasterPage />} />
          <Route path="master-data/shipping-dispatch/invoice-formats" element={<InvoiceFormatsPage />} />
          <Route path="master-data/shipping-dispatch/authorized-signatory" element={<AuthorizedSignatoryPage />} />
          <Route path="factories" element={<FactoriesPage />} />
          <Route path="master-data/factories" element={<FactoriesPage />} />
          <Route path="wood-types" element={<WoodTypesPage />} />
          <Route path="wood-thickness-prices" element={<WoodThicknessPricesPage />} />
          <Route path="metal-prices" element={<MetalPricesPage />} />
          <Route path="hardware-accessories" element={<HardwareAccessoriesPage />} />
          <Route path="wood-part-names" element={<WoodPartNamesPage />} />
          <Route path="additional-costs" element={<AdditionalCostsPage />} />
          <Route path="mdf-prices" element={<MdfPricesPage />} />
          <Route path="currency-rates" element={<CurrencyRatesMasterPage />} />
          <Route path="priorities" element={<PrioritiesPage />} />
          <Route path="buyers" element={<Navigate to="/admin/buyer-creation/list" replace />} />
          <Route path="buyer-creation/add" element={<AddBuyerPage />} />
          <Route path="buyer-creation/edit/:id" element={<AddBuyerPage />} />
          <Route path="buyer-creation/list" element={<ListBuyersPage />} />
          <Route path="purchase/indent" element={<PurchaseIndentPage />} />
          <Route path="purchase/indent/:id" element={<PurchaseIndentPage />} />
          <Route path="purchase/list-indents" element={<ListOfIndentsPage />} />
          <Route path="purchase/po-creation" element={<PurchasePoCreationPage />} />
          <Route path="purchase/po-creation/:id" element={<PurchasePoCreationPage />} />
          <Route path="purchase/list-po" element={<ListOfPoPage />} />
          <Route path="purchase/item-creation" element={<ItemCreationPage />} />
          <Route path="purchase/item-creation/:id" element={<ItemCreationPage />} />
          <Route path="purchase/list-items" element={<ListItemsPage />} />
          <Route path="inventory/stock-list" element={<InventoryStockListPage />} />
          <Route path="inventory/for-indent" element={<InventoryForIndentPage />} />
          <Route path="inventory/debit-note" element={<InventoryDebitNotePage />} />
          <Route path="store/material-issue" element={<MaterialIssuePage />} />
          <Route path="store/barcode-reading" element={<BarcodeReadingPage />} />
          <Route path="store/scan-label" element={<ScanLabelPage />} />
          <Route path="uoms" element={<UomsPage />} />
          <Route path="finish-codes" element={<FinishCodesPage />} />
          <Route path="hods" element={<HodsPage />} />
          <Route path="qc-names" element={<QcNamesPage />} />
          <Route path="merchants" element={<MerchantsPage />} />
          <Route path="ppt-themes" element={<PptThemesMasterPage />} />
          <Route path="module-weights" element={<ModuleWeightsPage />} />
          <Route path="machine-targets" element={<MachineTargetsPage />} />
          <Route path="machines-products" element={<MachinesProductsPage />} />
          <Route path="production-lines" element={<ProductionLinesPage />} />
          <Route path="shifts" element={<ShiftsPage />} />
          <Route path="production-entry" element={<ProductionEntryPage />} />
          <Route path="my-production" element={<MyProductionPage />} />
          <Route path="workflows" element={<WorkflowListPage />} />
          <Route path="workflows/:id" element={<WorkflowEditorPage />} />
          <Route path="flowchart" element={<FlowchartRunsPage />} />
          <Route path="flowchart/runs/:id" element={<FlowchartRunDetailPage />} />
          <Route path="checklist" element={<ChecklistHubPage />} />
          <Route path="checklist-templates" element={<ChecklistTemplatesPage />} />
          <Route path="my-checklists" element={<MyChecklistPage />} />
          <Route path="checklist/new" element={<AddChecklistPage />} />
          <Route path="checklist/list" element={<ListChecklistPage />} />
          <Route path="standalone-checklist/add" element={<AddChecklistPage />} />
          <Route path="standalone-checklist/list" element={<ListChecklistPage />} />

          {/* Product Catalogue 2.0 (Sourcewiz) Routes */}
          <Route path="sourcewiz" element={<SourcewizHubPage />} />
          <Route path="dashboard/directors" element={<DirectorsDashboardView />} />
          <Route path="sourcewiz/list-products" element={<SourcewizListProductsPage />} />
          <Route path="sourcewiz/products" element={<SourcewizProductsPage />} />
          <Route path="sourcewiz/products/:id" element={<SourcewizProductDetailPage />} />
          <Route path="sourcewiz/manage-products" element={<SourcewizManageProductsPage />} />
          <Route path="sourcewiz/create-catalogue" element={<SourcewizCreateCataloguePage />} />
          <Route path="sourcewiz/catalogue-history" element={<SourcewizCatalogueHistoryPage />} />
          <Route path="sourcewiz/edit-catalogue/:id" element={<SourcewizEditCataloguePage />} />
          <Route path="sourcewiz/product-form" element={<SourcewizProductFormPage />} />
          <Route path="sourcewiz/product-form/:id" element={<SourcewizProductFormPage />} />
          <Route path="sourcewiz/product-details/add" element={<SourcewizProductFormPage />} />
          <Route path="sourcewiz/product-details/edit/:id" element={<SourcewizProductFormPage />} />
          <Route path="sourcewiz/product-details/edit/:id/basic" element={<SourcewizProductFormPage />} />
          <Route path="sourcewiz/dashboard" element={<SourcewizHubPage />} />
          <Route path="sourcewiz/quotations" element={<SourcewizQuotationsPage />} />
          <Route path="sourcewiz/technical-library" element={<ProductTechnicalLibraryPage />} />
          <Route path="sourcewiz/rfqs" element={<SourcewizRfqsPage />} />

          <Route path="create-catalogue" element={<SourcewizCreateCataloguePage />} />
          <Route path="product-form" element={<SourcewizProductFormPage />} />
          <Route path="product-form/:id" element={<SourcewizProductFormPage />} />
          <Route path="products" element={<SourcewizProductsPage />} />
          <Route path="products/:id" element={<SourcewizProductDetailPage />} />
          <Route path="fms" element={<FmsHubPage />} />
          <Route path="fms/my-fms" element={<MyFmsPage />} />
          <Route path="fms/add" element={<AddFmsManagerPage />} />
          <Route path="fms/list" element={<ListFmsManagerPage />} />
          <Route path="fms/manager" element={<FmsManagerPage />} />

          {/* Material Inward Routes */}
          <Route path="material-inward/form" element={<MaterialInwardFormPage />} />
          <Route path="material-inward/store/:storeSlot" element={<MaterialInwardFormPage />} />
          <Route path="material-inward/list" element={<MaterialInwardListPage />} />
          <Route path="fms/forms" element={<FmsFormsHubPage />} />
          <Route path="fms/list-forms" element={<FmsFillListPage />} />
          <Route path="fms/fill/:fmsId" element={<FmsFillPage />} />
          <Route path="fms/:fmsId/steps" element={<ManageFmsStepsPage />} />
          <Route path="fms/:fmsId/grid" element={<FmsGridViewPage />} />
          <Route path="delegation" element={<DelegationHubPage />} />
          <Route path="delegation/list" element={<DelegationPage />} />
          <Route path="delegation/new" element={<AddDelegationPage />} />
          <Route path="delegation/user" element={<UserDelegationPage />} />
          <Route path="performance-dashboard" element={<DashboardPage />} />
          <Route path="contractors" element={<ContractorsPage />} />
          <Route path="factory-entries" element={<FactoryEntriesPage />} />
          <Route path="factory-entries/new" element={<FactoryEntryFormPage />} />
          <Route path="dpr-entry" element={<DprEntryPage />} />
          <Route path="machine-efficiency/hub" element={<MachineEfficiencyHubPage />} />
          <Route path="machine-efficiency/new" element={<AddMachineEfficiencyPage />} />
          <Route path="machine-efficiency" element={<ListMachineEfficiencyPage />} />
          <Route path="manufacturing/live-manufacturing" element={<LiveManufacturingPage />} />
          <Route path="manufacturing/production-progress" element={<ProductionProgressPage />} />
          <Route path="manufacturing/production-planning-sheet" element={<ProductionPlanningSheetPage />} />
          <Route path="manufacturing/production-insight" element={<NewProductionPlanningSheetPage />} />
          <Route path="performance-evaluation/list" element={<EvaluationsListPage />} />
          <Route path="performance-evaluation/hod" element={<HodEvaluationPage />} />
          <Route path="performance-evaluation/hr" element={<HrEvaluationPage />} />
          <Route path="performance-evaluation/employee-score" element={<EmployeeScorePage />} />
          <Route path="kpi-definitions" element={<KpiDefinitionsPage />} />
          <Route path="my-score" element={<MyScorePage />} />
          <Route path="rankings" element={<RankingsPage />} />
          <Route path="command-center" element={<CommandCenterPage />} />
          {/* Maintenance Module */}
          <Route path="maintenance/machine-details" element={<MachineDetailsPage />} />
          <Route path="maintenance/machine-maintenance-details" element={<MachineMaintenanceDetailsPage />} />
          <Route path="maintenance/machine-breakdown-details" element={<MachineBreakdownDetailsPage />} />
          <Route path="maintenance/amc-management" element={<AmcManagementPage />} />
          <Route path="maintenance/preventive-maintenance/pmc" element={<MaintenanceChecklistPage />} />
          <Route path="maintenance/maintenance-checklist" element={<MaintenanceChecklistPage />} />
          <Route path="maintenance/dashboard" element={<MaintenanceDashboardPage />} />
          <Route path="maintenance/work-orders" element={<WorkOrdersPage />} />
          <Route path="maintenance/preventive" element={<PreventiveMaintenancePage />} />
          <Route path="maintenance/equipment" element={<EquipmentAssetsPage />} />
          <Route path="maintenance/breakdowns" element={<BreakdownLogsPage />} />
          <Route path="maintenance/spare-parts" element={<SparePartsPage />} />

          {/* Order Management Module */}
          <Route path="order-management/new" element={<OrderInHandFormPage />} />
          <Route path="order-management/orders-list" element={<ListOfOrdersPage />} />
          <Route path="order-management/order-flow" element={<OrderFlowPage />} />
          <Route path="production-planning" element={<ProductionPlanningPage />} />
          <Route path="production-planning/plan" element={<ProductionPlanningPage />} />
          <Route path="production-planning/orders-list" element={<ProductionPlanningOrdersListPage />} />
          <Route path="order-management/list" element={<OrdersInHandListPage />} />
          <Route path="order-management/summary" element={<OrdersInHandSummaryPage />} />
          <Route path="order-management/buyers" element={<BuyerDashboardPage />} />

          <Route path="order-management/carton-orders/new" element={<BuyerCartonOrderFormPage />} />
          <Route path="order-management/:id" element={<OrderInHandFormPage />} />
          <Route path="crm/leads" element={<LeadsListPage />} />
          <Route path="crm/command-center" element={<LeadCommandCenterPage />} />
          <Route path="crm/lead-command-center" element={<LeadCommandCenterPage />} />
          <Route path="crm/leads/new" element={<LeadFormPage />} />
          <Route path="crm/leads/snap" element={<LeadSnapPage />} />
          <Route path="crm/laxmi-crm/lcrm1" element={<LaxmiCrmViewerPage variant="lcrm1" />} />
          <Route path="crm/laxmi-crm/lcrm2" element={<LaxmiCrmViewerPage variant="lcrm2" />} />
          <Route path="crm/leads/edit/:id" element={<LeadFormPage />} />
          <Route path="crm/leads/:id/edit" element={<LeadFormPage />} />
          <Route path="crm/leads/:id" element={<LeadDetailPage />} />
          <Route path="crm/dashboards" element={<CrmDashboardsPage />} />
          <Route path="shipping-dispatch" element={<ShippingDispatchDashboardPage />} />
          <Route path="shipping-dispatch/documentation" element={<ShippingDocumentationPage />} />
          <Route path="shipping-dispatch/documentation/invoice" element={<ShippingInvoicePage />} />
          <Route path="shipping-dispatch/documentation/invoice/new" element={<ShippingInvoiceEditorPage />} />
          <Route path="shipping-dispatch/documentation/invoice/:id" element={<ShippingInvoiceEditorPage />} />
          <Route path="shipping-dispatch/documentation/stuffing-sheet" element={<ShippingStuffingSheetPage />} />
          <Route path="shipping-dispatch/documentation/si" element={<ShippingInstructionPage />} />
          <Route path="shipping-dispatch/documentation/vgm" element={<ShippingVgmPage />} />
          <Route path="user-dashboard/delegation" element={<UserDelegationPage />} />
          <Route path="user-dashboard/checklist" element={<UserChecklistPage />} />
          <Route path="user-dashboard/fms" element={<MyFmsPage />} />
          <Route path="crm/quotations/hub" element={<QuotationsHubPage />} />
          <Route path="crm/quotations" element={<QuotationsListPage />} />
          <Route path="crm/quotations/new" element={<QuotationFormPage />} />
          <Route path="crm/complaints/hub" element={<ComplaintsHubPage />} />
          <Route path="crm/complaints" element={<ComplaintsListPage />} />
          <Route path="crm/complaints/new" element={<ComplaintFormPage />} />
          <Route path="crm/complaints/:id" element={<ComplaintDetailPage />} />
          <Route path="crm/investigation" element={<InvestigationListPage />} />
          <Route path="crm/investigation/new" element={<InvestigationFormPage />} />
          <Route path="crm/capa" element={<CapaListPage />} />
          <Route path="crm/capa/new" element={<CapaFormPage />} />
          <Route path="crm/buyers/new" element={<CreateBuyerPage />} />
          <Route path="crm/buyers/create" element={<CreateBuyerPage />} />
          <Route path="crm/buyers/edit/:id" element={<CreateBuyerPage />} />
          <Route path="crm/buyers/:id/edit" element={<CreateBuyerPage />} />
          <Route path="crm/buyers" element={<BuyerDirectoryPage />} />
          <Route path="crm/buyer-directory" element={<BuyerDirectoryPage />} />

          {/* QMS (Quality Management System) Routes */}
          <Route path="qms" element={<IqcInspectionPage />} />
          <Route path="qms/iqc" element={<IqcInspectionPage />} />
          <Route path="qms/dashboard" element={<QmsDashboardPage />} />
          <Route path="qms/inspections" element={<QmsInspectionsPage />} />
          <Route path="qms/ncr" element={<QmsNcrPage />} />
          <Route path="qms/capa" element={<QmsCapaPage />} />
          <Route path="qms/audits" element={<QmsAuditsPage />} />
          <Route path="qms/standards" element={<QmsStandardsPage />} />

          <Route path="costing/hub" element={<CostingHubPage />} />
          <Route path="costing/dashboard" element={<CostingDashboardPage />} />
          <Route path="costing/request-center" element={<CostingRequestCenterPage />} />
          <Route path="costing/sku-wise" element={<CostingRequestsProductsPage />} />
          <Route path="costing/merchant-wise" element={<CostingRequestsBunchesPage />} />
          <Route path="costing/requests/products" element={<CostingRequestsProductsPage />} />
          <Route path="costing/requests/bunches" element={<CostingRequestsBunchesPage />} />
          <Route path="costing/tracker" element={<CostingTrackerPage />} />
          <Route path="costing/buyer-quotes-history" element={<BuyerQuotesHistoryPage />} />
          <Route path="costing/list" element={<CostEstimationsListPage />} />
          <Route path="costing/new" element={<CostEstimationFormPage />} />
          <Route path="costing/edit/:id" element={<CostEstimationFormPage />} />
          <Route path="costing/detail/:id" element={<CostEstimationDetailPage />} />
          <Route path="costing/rates" element={<CostRatesMasterPage />} />
          <Route path="task-center" element={<TaskCenterDashboardPage />} />
          <Route path="buyers" element={<BuyersPage />} />
          <Route path="notifications" element={<NotificationCenterPage />} />
          <Route path="notification-templates" element={<NotificationTemplatesPage />} />
          <Route path="escalation-rules" element={<EscalationRulesPage />} />
          <Route path="reports" element={<ReportsHubPage />} />
          <Route path="reports/dashboard" element={<DashboardWidgetsPage />} />
          <Route path="reports/production-hub" element={<ProductionReportHubPage />} />
          <Route path="reports/daily-report" element={<DailyReportPage />} />
          <Route path="reports/em-production" element={<EmProductionReportPage />} />
          <Route path="reports/daily-production" element={<DailyProductionReportPage />} />
          <Route path="reports/detailed-production" element={<DetailedProductionReportPage />} />
          <Route path="reports/office-em" element={<OfficeEmReportPage />} />
          <Route path="reports/production-em" element={<ProductionEmReportPage />} />
          <Route path="reports/office-em-list" element={<EmListReportPage />} />

          <Route path="hr/manpower-details" element={<ManpowerDetailsPage />} />
          <Route path="hr/salaries" element={<SalariesPage />} />
          <Route path="hr/salary-records" element={<SalaryRecordsPage />} />
          <Route path="production/sampling-request" element={<SamplingRequestPage />} />
          <Route path="production/sampling-request/:id" element={<SamplingRequestPage />} />
          <Route path="production/list-samples" element={<ListSamplesPage />} />
          <Route path="production/sampling-tracker" element={<SamplingTrackerPage />} />
          <Route path="production/ppic" element={<PpicPage />} />
          <Route path="production/ppic/bom" element={<PpicBomPage />} />
          <Route path="production/ppic/material-planning" element={<PpicMaterialPlanningPage />} />
          <Route path="production/ppic/job-order-planning" element={<PpicJobOrderPlanningPage />} />
          <Route path="production/ppic/job-order" element={<PpicJobOrderPage />} />
          <Route path="hr/attendance-calculator" element={<AttendanceCalculatorPage />} />
          <Route path="hr/weekly-payroll" element={<WeeklyPayrollPage />} />
          <Route path="hr/monthly-salary-sheet" element={<MonthlySalarySheetPage />} />
          <Route path="hr/notices" element={<NoticesPage />} />
          <Route path="hr/annual-training-planner" element={<AnnualTrainingPlannerPage />} />
          <Route path="hr/kra" element={<KraPage />} />
          <Route path="hr/security" element={<SecurityNightFormPage />} />
          <Route path="hr/security/night-form" element={<SecurityNightFormPage />} />
          <Route path="hr/security/night-log-history" element={<SecurityNightLogHistoryPage />} />
          <Route path="hr/security/visitor-entry" element={<VisitorEntryPage />} />
          <Route path="hr/security/visitor-entry-history" element={<VisitorEntryHistoryPage />} />
          <Route path="hr/vehicle-request/form" element={<VehicleRequirementFormPage />} />
          <Route path="hr/vehicle-request/history" element={<VehicleRequestHistoryPage />} />
          <Route path="hr/vehicle-request/route-planning" element={<DriverRoutePlanningPage />} />
          <Route path="hr/recruitment-induction" element={<RecruitmentInductionPage />} />
          <Route path="hr/recruitment-induction/jobs" element={<RecruitmentInductionPage />} />
          <Route path="hr/recruitment-induction/job-list" element={<JobRequisitionListPage />} />
          <Route path="hr/recruitment-induction/candidates" element={<RecruitmentInductionPage />} />
          <Route path="hr/recruitment-induction/assessment" element={<CandidateAssessmentPage />} />
          <Route path="hr/recruitment-induction/assessment-results" element={<AssessmentResultListPage />} />
          <Route path="hr/recruitment-induction/induction-completion" element={<EmployeeInductionCompletionPage />} />
          <Route path="hr/recruitment-induction/induction-completion-list" element={<EmployeeInductionCompletionListPage />} />
          <Route path="hr/recruitment-induction/employee-assets" element={<EmployeeAssetManagementPage />} />
          <Route path="hr/recruitment-induction/separation-settlement" element={<EmployeeSeparationSettlementPage />} />
          <Route path="hr/recruitment-induction/onboarding" element={<RecruitmentInductionPage />} />
          <Route path="hr/candidate-assessment" element={<CandidateAssessmentPage />} />
          <Route path="reports/appraisal-index" element={<AppraisalIndexPage />} />
          <Route path="scheduled-reports" element={<ScheduledReportsPage />} />
          <Route path="my-dashboard" element={<DashboardWidgetsPage />} />
          <Route path="my-behaviour" element={<MyBehaviourPage />} />
          <Route path="behaviour-analytics" element={<BehaviourAnalyticsPage />} />
          <Route path="behaviour-health" element={<BehaviourHealthPage />} />
          <Route path="insights" element={<InsightsPage />} />
          <Route path="manager-feedback" element={<ManagerFeedbackPage />} />
          <Route path="behaviour-components" element={<BehaviourComponentsPage />} />
          <Route path="meetings" element={<MeetingsListPage />} />
          <Route path="meetings/new" element={<MeetingFormPage />} />
          <Route path="meetings/:id" element={<MeetingDetailPage />} />
          <Route path="meetings-dashboard" element={<MeetingDashboardPage />} />
          <Route path="documents" element={<DocumentsListPage />} />
          <Route path="documents/new" element={<DocumentFormPage />} />
          <Route path="documents/:id" element={<DocumentDetailPage />} />

          <Route path="kpi-engine" element={<KpiEngineDefinitionsPage />} />
          <Route path="kpi-engine/:id" element={<KpiDetailPage />} />
          <Route path="kpi-engine-dashboard" element={<KpiEngineDashboardPage />} />
          <Route path="kpi-engine-scores" element={<KpiEngineScoresPage />} />
          <Route path="standalone-checklist/add" element={<AddChecklistPage />} />
          <Route path="standalone-checklist/list" element={<ListChecklistPage />} />
          <Route path="help-tickets/hub" element={<HelpTicketHubPage />} />
          <Route path="help-tickets/new" element={<AddHelpTicketPage />} />
          <Route path="help-tickets/edit/:id" element={<AddHelpTicketPage />} />
          <Route path="help-tickets/all" element={<HelpTicketsListPage mode="all" />} />
          <Route path="help-tickets/assigned-to-me" element={<HelpTicketsListPage mode="assigned-to-me" />} />
          <Route path="help-tickets/assigned-by-me" element={<HelpTicketsListPage mode="assigned-by-me" />} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/admin" replace />} />
    </Routes></InitialPageLoad></Suspense>
  );
}
