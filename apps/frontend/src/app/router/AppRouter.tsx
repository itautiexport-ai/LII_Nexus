import { Navigate, Route, Routes } from "react-router-dom";
import { FinishingRecipePage } from "../../modules/finishing/pages/FinishingRecipePage";
import FinishingRecipeListPage from "../../modules/finishing/pages/FinishingRecipeListPage";
import FinishingLibraryPage from "../../modules/finishing/pages/FinishingLibraryPage";
import AttendanceCalculatorPage from "../../modules/hr/pages/AttendanceCalculatorPage";
import ManpowerDetailsPage from "../../modules/hr/pages/ManpowerDetailsPage";
import SalariesPage from "../../modules/hr/pages/SalariesPage";
import SalaryRecordsPage from "../../modules/hr/pages/SalaryRecordsPage";
import SamplingRequestPage from "../../modules/production/pages/SamplingRequestPage";
import ListSamplesPage from "../../modules/production/pages/ListSamplesPage";
import SamplingTrackerPage from "../../modules/production/pages/SamplingTrackerPage";
import PpicPage from "../../modules/production/pages/PpicPage";
import PpicBomPage from "../../modules/production/pages/PpicBomPage";
import PpicMaterialPlanningPage from "../../modules/production/pages/PpicMaterialPlanningPage";
import PpicJobOrderPlanningPage from "../../modules/production/pages/PpicJobOrderPlanningPage";
import PpicJobOrderPage from "../../modules/production/pages/PpicJobOrderPage";
import AddBuyerPage from "../../modules/buyercreation/pages/AddBuyerPage";
import ListBuyersPage from "../../modules/buyercreation/pages/ListBuyersPage";
import PurchaseIndentPage from "../../modules/purchase/pages/PurchaseIndentPage";
import ListOfIndentsPage from "../../modules/purchase/pages/ListOfIndentsPage";
import PurchasePoCreationPage, {
  ListOfPoPage,
} from "../../modules/purchase/pages/PurchasePoCreationPage";
import ItemCreationPage from "../../modules/purchase/pages/ItemCreationPage";
import ListItemsPage from "../../modules/purchase/pages/ListItemsPage";
import InventoryStockListPage from "../../modules/inventory/pages/InventoryStockListPage";
import BarcodeReadingPage from "../../modules/store/pages/BarcodeReadingPage";
import ScanLabelPage from "../../modules/store/pages/ScanLabelPage";
import AnnualTrainingPlannerPage from "../../modules/hr/pages/AnnualTrainingPlannerPage";
import DelegationHubPage from "../../modules/officeperf/delegation/pages/DelegationHubPage";
import LoginPage from "../../modules/auth/pages/LoginPage";
import ProtectedRoute from "../../shared/guards/ProtectedRoute";
import AdminLayout from "../../shared/components/AdminLayout";
import UsersPage from "../../modules/admin/users/pages/UsersPage";
import RolesPage from "../../modules/admin/roles/pages/RolesPage";
import PermissionsPage from "../../modules/admin/permissions/pages/PermissionsPage";
import DepartmentsPage from "../../modules/admin/organization/departments/pages/DepartmentsPage";
import KraPage from "../../modules/hr/pages/KraPage";
import DesignationsPage from "../../modules/admin/organization/designations/pages/DesignationsPage";
import EmployeesPage from "../../modules/admin/organization/employees/pages/EmployeesPage";
import GoalsPage from "../../modules/performance/pages/GoalsPage";
import ReviewsPage from "../../modules/performance/pages/ReviewsPage";
import ProductionLinesPage from "../../modules/admin/factory/productionLines/pages/ProductionLinesPage";
import ShiftsPage from "../../modules/admin/factory/shifts/pages/ShiftsPage";
import ProductionEntryPage from "../../modules/factory/pages/ProductionEntryPage";
import WoodTypesPage from "../../modules/admin/masterdata/pages/WoodTypesPage";
import FactoriesPage from "../../modules/admin/masterdata/pages/FactoriesPage";
import WoodThicknessPricesPage from "../../modules/admin/masterdata/pages/WoodThicknessPricesPage";
import MetalPricesPage from "../../modules/admin/masterdata/pages/MetalPricesPage";
import HardwareAccessoriesPage from "../../modules/admin/masterdata/pages/HardwareAccessoriesPage";
import WoodPartNamesPage from "../../modules/admin/masterdata/pages/WoodPartNamesPage";
import AdditionalCostsPage from "../../modules/admin/masterdata/pages/AdditionalCostsPage";
import MdfPricesPage from "../../modules/admin/masterdata/pages/MdfPricesPage";
import CurrencyRatesMasterPage from "../../modules/admin/masterdata/pages/CurrencyRatesMasterPage";
import PrioritiesPage from "../../modules/admin/masterdata/pages/PrioritiesPage";
import PptThemesMasterPage from "../../modules/admin/masterdata/pages/PptThemesMasterPage";
import MachinesProductsPage from "../../modules/documents/pages/MachinesProductsPage";
import MyProductionPage from "../../modules/factory/pages/MyProductionPage";
import WorkflowListPage from "../../modules/workflow/pages/WorkflowListPage";
import WorkflowEditorPage from "../../modules/workflow/pages/WorkflowEditorPage";
import FlowchartRunsPage from "../../modules/officeperf/flowchart/pages/FlowchartRunsPage";
import FlowchartRunDetailPage from "../../modules/officeperf/flowchart/pages/FlowchartRunDetailPage";
import ChecklistTemplatesPage from "../../modules/officeperf/checklist/pages/ChecklistTemplatesPage";
import MyChecklistPage from "../../modules/officeperf/checklist/pages/MyChecklistPage";
import DelegationPage from "../../modules/officeperf/delegation/pages/DelegationPage";
import AddDelegationPage from "../../modules/officeperf/delegation/pages/AddDelegationPage";
import DashboardPage from "../../modules/officeperf/dashboard/pages/DashboardPage";
import ContractorsPage from "../../modules/admin/factory/contractors/pages/ContractorsPage";
import FactoryEntryFormPage from "../../modules/factory/pages/FactoryEntryFormPage";
import FactoryEntriesPage from "../../modules/factory/pages/FactoryEntriesPage";
import KpiDefinitionsPage from "../../modules/scoring/pages/KpiDefinitionsPage";
import MyScorePage from "../../modules/scoring/pages/MyScorePage";
import RankingsPage from "../../modules/scoring/pages/RankingsPage";
import CommandCenterPage from "../../modules/commandcenter/pages/CommandCenterPage";
import LeadsListPage from "../../modules/crm/pages/LeadsListPage";
import LeadCommandCenterPage from "../../modules/crm/pages/LeadCommandCenterPage";
import LeadFormPage from "../../modules/crm/pages/LeadFormPage";
import LeadSnapPage from "../../modules/crm/pages/LeadSnapPage";
import LaxmiCrmViewerPage from "../../modules/crm/pages/LaxmiCrmViewerPage";
import LeadDetailPage from "../../modules/crm/pages/LeadDetailPage";
import CrmDashboardsPage from "../../modules/crm/pages/CrmDashboardsPage";
import { UserDelegationPage } from "../../modules/userdashboard/pages/UserDelegationPage";
import { UserChecklistPage } from "../../modules/userdashboard/pages/UserChecklistPage";
import { UserFmsPage } from "../../modules/userdashboard/pages/UserFmsPage";
import { MyFmsPage } from "../../modules/fms/pages/MyFmsPage";
import QuotationsListPage from "../../modules/crm/pages/QuotationsListPage";
import QuotationFormPage from "../../modules/crm/pages/QuotationFormPage";
import ComplaintsListPage from "../../modules/crm/pages/ComplaintsListPage";
import ComplaintFormPage from "../../modules/crm/pages/ComplaintFormPage";
import ComplaintDetailPage from "../../modules/crm/pages/ComplaintDetailPage";
import InvestigationListPage from "../../modules/crm/pages/InvestigationListPage";
import InvestigationFormPage from "../../modules/crm/pages/InvestigationFormPage";
import CapaListPage from "../../modules/crm/pages/CapaListPage";
import CapaFormPage from "../../modules/crm/pages/CapaFormPage";
import CreateBuyerPage from "../../modules/crm/pages/CreateBuyerPage";
import BuyerDirectoryPage from "../../modules/crm/pages/BuyerDirectoryPage";
import CostingHubPage from "../../modules/costing/pages/CostingHubPage";
import CostingDashboardPage from "../../modules/costing/pages/CostingDashboardPage";
import CostEstimationsListPage from "../../modules/costing/pages/CostEstimationsListPage";
import CostEstimationFormPage from "../../modules/costing/pages/CostEstimationFormPage";
import CostEstimationDetailPage from "../../modules/costing/pages/CostEstimationDetailPage";
import CostRatesMasterPage from "../../modules/costing/pages/CostRatesMasterPage";
import CostingRequestCenterPage from "../../modules/costing/pages/CostingRequestCenterPage";
import CostingRequestsProductsPage from "../../modules/costing/pages/CostingRequestsProductsPage";
import CostingRequestsBunchesPage from "../../modules/costing/pages/CostingRequestsBunchesPage";
import CostingTrackerPage from "../../modules/costing/pages/CostingTrackerPage";
import BuyerQuotesHistoryPage from "../../modules/costing/pages/BuyerQuotesHistoryPage";
import BuyersPage from "../../modules/admin/masterdata/pages/BuyersPage";
import UomsPage from "../../modules/admin/masterdata/pages/UomsPage";
import FinishCodesPage from "../../modules/admin/masterdata/pages/FinishCodesPage";
import HodsPage from "../../modules/admin/masterdata/pages/HodsPage";
import QcNamesPage from "../../modules/admin/masterdata/pages/QcNamesPage";
import MerchantsPage from "../../modules/admin/masterdata/pages/MerchantsPage";
import ModuleWeightsPage from "../../modules/admin/masterdata/pages/ModuleWeightsPage";
import NotificationCenterPage from "../../modules/notifications/pages/NotificationCenterPage";
import NotificationTemplatesPage from "../../modules/notifications/pages/NotificationTemplatesPage";
import EscalationRulesPage from "../../modules/notifications/pages/EscalationRulesPage";
import ReportsHubPage from "../../modules/reports/pages/ReportsHubPage";
import OfficeEmReportPage from "../../modules/reports/pages/OfficeEmReportPage";
import ProductionEmReportPage from "../../modules/reports/pages/ProductionEmReportPage";
import EmListReportPage from "../../modules/reports/pages/EmListReportPage";
import ScheduledReportsPage from "../../modules/reports/pages/ScheduledReportsPage";
import MisScoreReportPage from "../../modules/reports/pages/MisScoreReportPage";
import CumulativeScoreCardsPage from "../../modules/reports/pages/CumulativeScoreCardsPage";
import AppraisalIndexPage from "../../modules/reports/pages/AppraisalIndexPage";
import DashboardWidgetsPage from "../../modules/reports/pages/DashboardWidgetsPage";
import DailyProductionReportPage from "../../modules/reports/pages/DailyProductionReportPage";
import DetailedProductionReportPage from "../../modules/reports/pages/DetailedProductionReportPage";
import DailyReportPage from "../../modules/reports/pages/DailyReportPage";
import LeadReportPage from "../../modules/reports/pages/LeadReportPage";
import MyBehaviourPage from "../../modules/behaviour/pages/MyBehaviourPage";
import BehaviourAnalyticsPage from "../../modules/behaviour/pages/BehaviourAnalyticsPage";
import BehaviourHealthPage from "../../modules/behaviour/pages/BehaviourHealthPage";
import InsightsPage from "../../modules/behaviour/pages/InsightsPage";
import ManagerFeedbackPage from "../../modules/behaviour/pages/ManagerFeedbackPage";
import BehaviourComponentsPage from "../../modules/behaviour/pages/BehaviourComponentsPage";
import MeetingsListPage from "../../modules/meetings/pages/MeetingsListPage";
import MeetingFormPage from "../../modules/meetings/pages/MeetingFormPage";
import MeetingDetailPage from "../../modules/meetings/pages/MeetingDetailPage";
import MeetingDashboardPage from "../../modules/meetings/pages/MeetingDashboardPage";
import DocumentsListPage from "../../modules/documents/pages/DocumentsListPage";
import DocumentFormPage from "../../modules/documents/pages/DocumentFormPage";
import OrderInHandFormPage from "../../modules/ordermanagement/pages/OrderInHandFormPage";
import ListOfOrdersPage from "../../modules/ordermanagement/pages/ListOfOrdersPage";
import OrderFlowPage from "../../modules/ordermanagement/pages/OrderFlowPage";
import ProductionPlanningPage from "../../modules/productionplanning/pages/ProductionPlanningPage";
import ProductionPlanningOrdersListPage from "../../modules/productionplanning/pages/ProductionPlanningOrdersListPage";
import OrdersInHandListPage from "../../modules/ordermanagement/pages/OrdersInHandListPage";
import OrdersInHandSummaryPage from "../../modules/ordermanagement/pages/OrdersInHandSummaryPage";
import BuyerDashboardPage from "../../modules/ordermanagement/pages/BuyerDashboardPage";
import DocumentDetailPage from "../../modules/documents/pages/DocumentDetailPage";

import BuyerCartonOrderFormPage from "../../modules/ordermanagement/pages/BuyerCartonOrderFormPage";

import KpiEngineDefinitionsPage from "../../modules/kpiengine/pages/KpiDefinitionsPage";
import KpiDetailPage from "../../modules/kpiengine/pages/KpiDetailPage";
import KpiEngineDashboardPage from "../../modules/kpiengine/pages/KpiEngineDashboardPage";
import KpiEngineScoresPage from "../../modules/kpiengine/pages/KpiEngineScoresPage";
import DprEntryPage from "../../modules/dpr/pages/DprEntryPage";
import { AddChecklistPage } from "../../modules/checklist/pages/AddChecklistPage";
import { ListChecklistPage } from "../../modules/checklist/pages/ListChecklistPage";
import ChecklistHubPage from "../../modules/checklist/pages/ChecklistHubPage";
import FmsHubPage from "../../modules/fms/pages/FmsHubPage";
import { AddFmsManagerPage } from "../../modules/fms/pages/AddFmsManagerPage";
import { ListFmsManagerPage } from "../../modules/fms/pages/ListFmsManagerPage";
import { ManageFmsStepsPage } from "../../modules/fms/pages/ManageFmsStepsPage";
import { FmsGridViewPage } from "../../modules/fms/pages/FmsGridViewPage";
import { FmsFormsHubPage } from "../../modules/fms/pages/FmsFormsHubPage";
import { FmsFillListPage } from "../../modules/fms/pages/FmsFillListPage";
import { FmsFillPage } from "../../modules/fms/pages/FmsFillPage";
import AddHelpTicketPage from "../../modules/admin/helptickets/pages/AddHelpTicketPage";
import HelpTicketsListPage from "../../modules/admin/helptickets/pages/HelpTicketsListPage";
import MachineTargetsPage from "../../modules/admin/masterdata/pages/MachineTargetsPage";
import AddMachineEfficiencyPage from "../../modules/admin/machineefficiency/pages/AddMachineEfficiencyPage";
import ListMachineEfficiencyPage from "../../modules/admin/machineefficiency/pages/ListMachineEfficiencyPage";
import ModuleLandingPage from "../../shared/pages/ModuleLandingPage";
import MaterialInwardFormPage from "../../modules/material-inward/pages/MaterialInwardFormPage";
import MaterialInwardListPage from "../../modules/material-inward/pages/MaterialInwardListPage";

import ProductionProgressPage from "../../modules/manufacturing/pages/ProductionProgressPage";
import { FmsManagerPage } from "../../modules/fms/pages/FmsManagerPage";
import ProductionPlanningSheetPage from "../../modules/manufacturing/pages/ProductionPlanningSheetPage";
import NewProductionPlanningSheetPage from "../../modules/manufacturing/pages/NewProductionPlanningSheetPage";
import LiveManufacturingPage from "../../modules/manufacturing/pages/LiveManufacturingPage";
import WhatsAppIntegrationPage from "../../modules/admin/whatsapp/pages/WhatsAppIntegrationPage";

import IqcInspectionPage from "../../modules/qms/pages/IqcInspectionPage";
import QmsDashboardPage from "../../modules/qms/pages/QmsDashboardPage";
import QmsInspectionsPage from "../../modules/qms/pages/QmsInspectionsPage";
import QmsNcrPage from "../../modules/qms/pages/QmsNcrPage";
import QmsCapaPage from "../../modules/qms/pages/QmsCapaPage";
import QmsAuditsPage from "../../modules/qms/pages/QmsAuditsPage";
import QmsStandardsPage from "../../modules/qms/pages/QmsStandardsPage";

import HodEvaluationPage from "../../modules/performance-evaluation/pages/HodEvaluationPage";
import HrEvaluationPage from "../../modules/performance-evaluation/pages/HrEvaluationPage";
import EmployeeScorePage from "../../modules/performance-evaluation/pages/EmployeeScorePage";
import EvaluationsListPage from "../../modules/performance-evaluation/pages/EvaluationsListPage";
import HomePage from "../../modules/dashboard/pages/HomePage";
import DocumentLibraryPage from "../../modules/resourcescenter/pages/DocumentLibraryPage";
import FactoryDocumentsPage from "../../modules/resourcescenter/pages/FactoryDocumentsPage";
import ImportantUrlsPage from "../../modules/resourcescenter/pages/ImportantUrlsPage";
import SopsPage from "../../modules/resourcescenter/pages/SopsPage";
import PoliciesPage from "../../modules/resourcescenter/pages/PoliciesPage";
import FormsPage from "../../modules/resourcescenter/pages/FormsPage";
import TemplatesPage from "../../modules/resourcescenter/pages/TemplatesPage";
import ManualsPage from "../../modules/resourcescenter/pages/ManualsPage";
import FormatsLibraryPage from "../../modules/resourcescenter/pages/FormatsLibraryPage";
import SourcewizProductFormPage from "../../modules/sourcewiz/pages/SourcewizProductFormPage";
import SourcewizProductsPage from "../../modules/sourcewiz/pages/SourcewizProductsPage";
import SourcewizListProductsPage from "../../modules/sourcewiz/pages/SourcewizListProductsPage";
import SourcewizManageProductsPage from "../../modules/sourcewiz/pages/SourcewizManageProductsPage";
import SourcewizProductDetailPage from "../../modules/sourcewiz/pages/SourcewizProductDetailPage";
import SourcewizCreateCataloguePage from "../../modules/sourcewiz/pages/SourcewizCreateCataloguePage";
import SourcewizCatalogueHistoryPage from "../../modules/sourcewiz/pages/SourcewizCatalogueHistoryPage";
import SourcewizEditCataloguePage from "../../modules/sourcewiz/pages/SourcewizEditCataloguePage";
import ShippingDispatchDashboardPage from "../../modules/shippingdispatch/pages/ShippingDispatchDashboardPage";
import ShippingDocumentationPage from "../../modules/shippingdispatch/pages/ShippingDocumentationPage";
import ShippingInvoicePage from "../../modules/shippingdispatch/pages/ShippingInvoicePage";
import ShippingInvoiceEditorPage from "../../modules/shippingdispatch/pages/ShippingInvoiceEditorPage";
import ShippingStuffingSheetPage from "../../modules/shippingdispatch/pages/ShippingStuffingSheetPage";
import ShippingInstructionPage from "../../modules/shippingdispatch/pages/ShippingInstructionPage";
import ShippingVgmPage from "../../modules/shippingdispatch/pages/ShippingVgmPage";
import SourcewizDashboardPage from "../../modules/sourcewiz/pages/SourcewizDashboardPage";
import SourcewizHubPage from "../../modules/sourcewiz/pages/SourcewizHubPage";
import SourcewizQuotationsPage from "../../modules/sourcewiz/pages/SourcewizQuotationsPage";
import ProductTechnicalLibraryPage from "../../modules/sourcewiz/pages/ProductTechnicalLibraryPage";
import SourcewizRfqsPage from "../../modules/sourcewiz/pages/SourcewizRfqsPage";
import SourcewizCataloguePreviewPage from "../../modules/sourcewiz/pages/SourcewizCataloguePreviewPage";
import SharedDeckViewerPage from "../../modules/sourcewiz/pages/SharedDeckViewerPage";
import NoticesPage from "../../modules/hr/pages/NoticesPage";
import WeeklyPayrollPage from "../../modules/hr/pages/WeeklyPayrollPage";
import MonthlySalarySheetPage from "../../modules/hr/pages/MonthlySalarySheetPage";
import SecurityNightFormPage from "../../modules/hr/pages/SecurityNightFormPage";
import SecurityNightLogHistoryPage from "../../modules/hr/pages/SecurityNightLogHistoryPage";
import VisitorEntryPage from "../../modules/hr/pages/VisitorEntryPage";
import VisitorEntryHistoryPage from "../../modules/hr/pages/VisitorEntryHistoryPage";
import VehicleRequirementFormPage from "../../modules/hr/pages/VehicleRequirementFormPage";
import VehicleRequestHistoryPage from "../../modules/hr/pages/VehicleRequestHistoryPage";
import DriverRoutePlanningPage from "../../modules/hr/pages/DriverRoutePlanningPage";
import RecruitmentInductionPage from "../../modules/hr/pages/RecruitmentInductionPage";
import JobRequisitionListPage from "../../modules/hr/pages/JobRequisitionListPage";
import CandidateAssessmentPage from "../../modules/hr/pages/CandidateAssessmentPage";
import AssessmentResultListPage from "../../modules/hr/pages/AssessmentResultListPage";
import EmployeeInductionCompletionPage from "../../modules/hr/pages/EmployeeInductionCompletionPage";
import EmployeeInductionCompletionListPage from "../../modules/hr/pages/EmployeeInductionCompletionListPage";
import EmployeeAssetManagementPage from "../../modules/hr/pages/EmployeeAssetManagementPage";
import EmployeeSeparationSettlementPage from "../../modules/hr/pages/EmployeeSeparationSettlementPage";
import { MasterDataHubPage } from "../../modules/admin/masterdata/pages/MasterDataHubPage";
import {
  AdministrativeMasterHubPage,
  HumanResourceMasterHubPage,
  CostingMasterHubPage,
  ShippingDispatchMasterHubPage,
  InventoryAndProcurementMasterHubPage,
} from "../../modules/admin/masterdata/pages/MasterDataSubHubPage";
import {
  StoreCreationMasterPage,
  GroupCreationMasterPage,
  SubGroupMasterPage,
  ContractorNameMasterPage,
  CompanyManpowerMasterPage,
  SupplierMasterPage,
  ListSuppliersPage,
  VendorMasterPage,
  ListVendorsPage,
} from "../../modules/admin/masterdata/pages/InventoryProcurementMastersPage";
import InvoiceFormatsPage from "../../modules/admin/masterdata/pages/InvoiceFormatsPage";
import AuthorizedSignatoryPage from "../../modules/admin/masterdata/pages/AuthorizedSignatoryPage";
import { MachineEfficiencyHubPage } from "../../modules/admin/machineefficiency/pages/MachineEfficiencyHubPage";
import { QuotationsHubPage } from "../../modules/crm/pages/QuotationsHubPage";
import { ComplaintsHubPage } from "../../modules/crm/pages/ComplaintsHubPage";
import { HelpTicketHubPage } from "../../modules/admin/helptickets/pages/HelpTicketHubPage";
import { ProductionReportHubPage } from "../../modules/reports/pages/ProductionReportHubPage";
import TaskCenterDashboardPage from "../../modules/taskcenter/pages/TaskCenterDashboardPage";
import MaintenanceDashboardPage from "../../modules/maintenance/pages/MaintenanceDashboardPage";
import WorkOrdersPage from "../../modules/maintenance/pages/WorkOrdersPage";
import PreventiveMaintenancePage from "../../modules/maintenance/pages/PreventiveMaintenancePage";
import EquipmentAssetsPage from "../../modules/maintenance/pages/EquipmentAssetsPage";
import BreakdownLogsPage from "../../modules/maintenance/pages/BreakdownLogsPage";
import SparePartsPage from "../../modules/maintenance/pages/SparePartsPage";
import MachineDetailsPage from "../../modules/maintenance/pages/MachineDetailsPage";
import MachineMaintenanceDetailsPage from "../../modules/maintenance/pages/MachineMaintenanceDetailsPage";
import MachineBreakdownDetailsPage from "../../modules/maintenance/pages/MachineBreakdownDetailsPage";
import AmcManagementPage from "../../modules/maintenance/pages/AmcManagementPage";
import MaintenanceChecklistPage from "../../modules/maintenance/pages/MaintenanceChecklistPage";
import RoleDashboardPage from "../../modules/dashboard/pages/RoleDashboardPage";
import JarvisAssistantPage from "../../modules/jarvis/pages/JarvisAssistantPage";
import MaterialIssuePage from "../../modules/store/pages/MaterialIssuePage";
import InventoryForIndentPage from "../../modules/inventory/pages/InventoryForIndentPage";
import InventoryDebitNotePage from "../../modules/inventory/pages/InventoryDebitNotePage";

export default function AppRouter() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/view-deck/:token" element={<SharedDeckViewerPage />} />
      <Route path="/catalogue/:token" element={<SharedDeckViewerPage />} />
      <Route path="/catalogue-preview/:id" element={<SourcewizCataloguePreviewPage />} />

      <Route element={<ProtectedRoute />}>
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<HomePage />} />
          <Route path="jarvis" element={<JarvisAssistantPage />} />
          <Route path="dashboard/directors" element={<RoleDashboardPage roleType="directors" />} />
          <Route path="dashboard/gm" element={<RoleDashboardPage roleType="gm" />} />
          <Route path="dashboard/hods" element={<RoleDashboardPage roleType="hods" />} />
          <Route path="dashboard/merchants" element={<RoleDashboardPage roleType="merchants" />} />
          <Route path="dashboard/managers" element={<RoleDashboardPage roleType="managers" />} />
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
          <Route path="reports/lead-report" element={<LeadReportPage />} />
          <Route path="reports/dashboard" element={<DashboardWidgetsPage />} />
          <Route path="reports/production-hub" element={<ProductionReportHubPage />} />
          <Route path="reports/daily-report" element={<DailyReportPage />} />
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
    </Routes>
  );
}
