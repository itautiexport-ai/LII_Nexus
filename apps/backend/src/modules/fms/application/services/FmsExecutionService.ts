import { creatorTaskOwner, validateTaskOwnerEmployee } from "./FmsTaskOwnerService";
import { dependencyIds, validateDependencies, withFmsDependencyLock } from "./FmsDependencyValidation";
import { v4 as uuidv4 } from "uuid";
import { NotificationService } from "../../../notifications/application/services/NotificationService";
import { MySqlNotificationRepository } from "../../../notifications/infrastructure/repositories/MySqlNotificationRepository";

export interface StartFmsInstanceDto {
  referenceTitle: string;
  formData?: any;
  creatorId?: string;
  taskOwnerId?: string;
}

export interface CompleteFmsStepDto {
  inputData: any;
}

export interface MyTasksOptions {
  statusFilter?: string;
  page?: number;
  pageSize?: number;
  search?: string;
  process?: string;
}

export interface MyTasksResult {
  items: any[];
  totalItems: number;
  page: number;
  pageSize: number;
  totalPages: number;
  counts: {
    actionNeeded: number;
    pending: number;
    completed: number;
    total: number;
  };
  processNames: string[];
}

export class FmsExecutionService {
  private notificationService: NotificationService;

  constructor(private dbPool: any) {
    this.notificationService = new NotificationService(new MySqlNotificationRepository());
  }

  async startFmsInstance(fmsManagerId: string, dto: StartFmsInstanceDto) {
    const instanceId = uuidv4();

    await withFmsDependencyLock(this.dbPool, async db => {
      if (dto.taskOwnerId) await validateTaskOwnerEmployee(db, dto.taskOwnerId);
      const [steps] = await db.query(
        "SELECT id, depends_on_step_ids FROM fms_steps WHERE fms_id = ? ORDER BY sequence_order ASC", [fmsManagerId]
      );
      for (const step of steps) await validateDependencies(db, step.depends_on_step_ids, step.id);
      await db.query(
        "INSERT INTO fms_instances (id, fms_manager_id, reference_title, status, form_data, creator_id, task_owner_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP())",
        [instanceId, fmsManagerId, dto.referenceTitle, 'In Progress', dto.formData ? JSON.stringify(dto.formData) : null, dto.creatorId || null, dto.taskOwnerId || null]
      );
      for (const step of steps) {
        await db.query(
          "INSERT INTO fms_instance_steps (id, instance_id, fms_step_id, status, created_at) VALUES (?, ?, ?, ?, UTC_TIMESTAMP())",
          [uuidv4(), instanceId, step.id, 'Pending']
        );
      }

      const [mgrRows] = await db.query("SELECT name FROM fms_managers WHERE id = ? LIMIT 1", [fmsManagerId]);
      const mgrName = String(mgrRows?.[0]?.name || "").replace(/\s+/g, " ").trim().toLowerCase();
      if (mgrName === "buyer order to carton order") {
        const companyVal = dto.formData?.companyName || dto.formData?.company_name || null;
        const aliasVal = dto.formData?.aliasName || dto.formData?.alias_name || null;
        try {
          await db.query(
            "INSERT INTO buyer_carton_orders (id, erp_order_number, company_name, alias_name) VALUES (?, ?, ?, ?)",
            [uuidv4(), dto.referenceTitle, companyVal, aliasVal]
          );
        } catch (_cartonErr) {
          // Non-fatal if buyer_carton_orders schema differs or duplicate exists
        }
      }
    });

    // Notify initial steps
    const actionableStepIds = await this._computeActionableSteps(instanceId);
    if (actionableStepIds.length > 0) {
      const placeholders = actionableStepIds.map(() => '?').join(',');
      await this.dbPool.query(`UPDATE fms_instance_steps SET status = 'In Progress' WHERE id IN (${placeholders})`, actionableStepIds);

      const [initialSteps] = await this.dbPool.query(`
        SELECT fis.id as instanceStepId, fs.step_name as stepName, fs.doer_employee_ids as doerEmployeeIds, fi.creator_id as creatorId, fi.task_owner_id as taskOwnerId, fm.name as managerName
        FROM fms_instance_steps fis
        JOIN fms_instances fi ON fis.instance_id = fi.id
        JOIN fms_steps fs ON fis.fms_step_id = fs.id
        JOIN fms_managers fm ON fi.fms_manager_id = fm.id
        WHERE fis.id IN (${placeholders})
      `, actionableStepIds);

      for (const step of initialSteps) {
        await this.notifyDoers(step);
      }
    }

    return { id: instanceId, message: "FMS instance started successfully" };
  }

  private async _computeActionableSteps(instanceId: string): Promise<string[]> {
    const query = `
      SELECT
        fis.id as instanceStepId,
        fs.id as stepId,
        fs.is_sequential as isSequential,
        fs.depends_on_step_ids as explicitDependsOn,
        fis.status,
        fs.sequence_order as sequenceOrder
      FROM fms_instance_steps fis
      JOIN fms_steps fs ON fis.fms_step_id = fs.id
      WHERE fis.instance_id = ?
      ORDER BY fs.sequence_order ASC
    `;
    const [rows] = await this.dbPool.query(query, [instanceId]);

    let currentBlock: string[] = [];
    let previousBlock: string[] = [];
    const computedDeps = new Map<string, string[]>();
    const stepIdToInstanceStepId = new Map<string, string>();

    for (const row of rows) {
      stepIdToInstanceStepId.set(row.stepId, row.instanceStepId);
    }

    for (const row of rows) {
      const explicit = dependencyIds(row.explicitDependsOn);
      const isSeq = !!row.isSequential;
      let deps: string[] = [];

      if (explicit && explicit.length > 0) {
        const localDeps: string[] = [];
        let hasUnmetExternalDep = false;

        for (const depStepId of explicit) {
          const localInstStepId = stepIdToInstanceStepId.get(depStepId);
          if (localInstStepId) {
            localDeps.push(localInstStepId);
          } else {
            // Check cross-FMS step dependency in database
            const [extRows] = await this.dbPool.query(
              "SELECT id FROM fms_instance_steps WHERE fms_step_id = ? AND status IN ('Completed', 'Skipped') LIMIT 1",
              [depStepId]
            );
            if (!extRows || extRows.length === 0) {
              hasUnmetExternalDep = true;
            }
          }
        }

        deps = localDeps;
        if (hasUnmetExternalDep) {
          deps.push("__UNSATISFIED_EXTERNAL_DEP__");
        }
        previousBlock = currentBlock.length > 0 ? [...currentBlock] : [...previousBlock];
        currentBlock = [row.instanceStepId];
      } else {
        if (isSeq) {
           deps = currentBlock.length > 0 ? [...currentBlock] : [...previousBlock];
           previousBlock = currentBlock.length > 0 ? [...currentBlock] : [...previousBlock];
           currentBlock = [row.instanceStepId];
        } else {
           if (currentBlock.length > 0) {
             const lastInstanceStepId = currentBlock[currentBlock.length - 1];
             const lastRow = rows.find((r: any) => r.instanceStepId === lastInstanceStepId);
             if (lastRow && lastRow.isSequential) {
                previousBlock = [...currentBlock];
                currentBlock = [row.instanceStepId];
                deps = [...previousBlock];
             } else {
                currentBlock.push(row.instanceStepId);
                deps = [...previousBlock];
             }
           } else {
             currentBlock.push(row.instanceStepId);
             deps = [];
           }
        }
      }
      computedDeps.set(row.instanceStepId, deps);
    }

    const actionableIds: string[] = [];
    for (const row of rows) {
      if (row.status === 'Pending') {
        const deps = computedDeps.get(row.instanceStepId) || [];
        let allMet = true;
        for (const depId of deps) {
           const depRow = rows.find((r: any) => r.instanceStepId === depId);
           if (!depRow || (depRow.status !== 'Completed' && depRow.status !== 'Skipped')) {
             allMet = false;
             break;
           }
        }
        if (allMet) {
          actionableIds.push(row.instanceStepId);
        }
      }
    }

    return actionableIds;
  }

  private async notifyDoers(step: any) {
    let doers: string[] = [];
    try {
      doers = typeof step.doerEmployeeIds === 'string' ? JSON.parse(step.doerEmployeeIds) : step.doerEmployeeIds;
    } catch (_e) {
      /* ignore JSON parse error */
    }

    if (!Array.isArray(doers) || doers.length === 0) {
      const owner = step.taskOwnerId || step.creatorId;
      if (owner) doers = [owner];
    }

    for (const doerId of doers) {
      if (!doerId) continue;
      try {
        let assignedUserId = doerId;
        const [empRows] = await this.dbPool.query(
          "SELECT user_id FROM employees WHERE id = ? AND user_id IS NOT NULL",
          [doerId]
        );
        if (empRows && empRows.length > 0 && empRows[0].user_id) {
          assignedUserId = empRows[0].user_id;
        } else {
          const [userRows] = await this.dbPool.query(
            "SELECT id FROM users WHERE id = ?",
            [doerId]
          );
          if (!userRows || userRows.length === 0) {
            continue;
          }
        }

        await this.notificationService.notify({
          type: "new_task_assigned",
          module: "workflow",
          referenceType: "fms_step",
          referenceId: step.instanceStepId,
          assignedUserId,
          title: `FMS Task Actionable: ${step.stepName}`,
          description: `A task in the FMS workflow "${step.managerName}" is now ready for your action.`,
          priority: "medium",
          actionLabel: "View Tasks",
          actionUrl: "/admin/fms/tasks"
        });
      } catch (err) {
        console.error("Failed to send notification:", err);
      }
    }
  }

  async getMyPendingTasks(
    employeeId: string,
    optionsOrStatus?: string | MyTasksOptions
  ): Promise<MyTasksResult> {
    const options: MyTasksOptions =
      typeof optionsOrStatus === "string"
        ? { statusFilter: optionsOrStatus }
        : optionsOrStatus || {};

    const statusFilter = options.statusFilter || "under_process";
    const page = Math.max(1, options.page || 1);
    const pageSize = options.pageSize && options.pageSize > 0 ? options.pageSize : 100;
    const search = (options.search || "").toLowerCase().trim();
    const processFilter = options.process && options.process !== "all" ? options.process : undefined;

    const query = `
      SELECT
        fis.id as instanceStepId,
        fi.id as instanceId,
        fi.reference_title as referenceTitle,
        fi.form_data as formData,
        fm.name as managerName,
        fs.step_name as stepName,
        fs.timeline_hours as timelineHours,
        fs.timeline_unit as timelineUnit,
        fs.is_sequential as isSequential,
        fs.doer_employee_ids as doerEmployeeIds,
        fs.sequence_order as sequenceOrder,
        fi.creator_id as creatorId,
        fi.task_owner_id as taskOwnerId,
        fis.status,
        fis.created_at as assignedAt,
        fis.completed_at as completedAt,
        fis.completed_by as completedBy,
        fis.input_data as inputData,
        ce.full_name as completedByName
      FROM fms_instance_steps fis
      JOIN fms_instances fi ON fis.instance_id = fi.id
      JOIN fms_steps fs ON fis.fms_step_id = fs.id
      JOIN fms_managers fm ON fi.fms_manager_id = fm.id
      LEFT JOIN employees ce ON fis.completed_by = ce.id
      ORDER BY fis.created_at DESC
    `;
    const [rows] = await this.dbPool.query(query);

    // 1. Filter where employee is a doer, creator (if unassigned), or completedBy
    const allMyTasks = (rows as any[]).filter((row: any) => {
      let doers = [];
      try {
        doers = typeof row.doerEmployeeIds === 'string' ? JSON.parse(row.doerEmployeeIds) : row.doerEmployeeIds;
      } catch (_e) {
        /* ignore JSON parse error */
      }

      if (!Array.isArray(doers)) doers = [];

      const isDoer = doers.includes(employeeId);
      const isCreator = creatorTaskOwner(row.creatorId, row.taskOwnerId, row.status, row.completedBy) === employeeId;
      const isCompletedBy = row.completedBy === employeeId;

      // If a step has no assigned doers, default to the creator of the FMS instance
      if (doers.length === 0 && isCreator) {
        return true;
      }

      return isDoer || isCompletedBy;
    }).map((row: any) => ({
      instanceStepId: row.instanceStepId,
      instanceId: row.instanceId,
      referenceTitle: row.referenceTitle,
      managerName: row.managerName,
      formData: typeof row.formData === 'string' && row.formData ? JSON.parse(row.formData) : (row.formData || {}),
      stepName: row.stepName,
      sequenceOrder: row.sequenceOrder,
      timelineHours: parseFloat(row.timelineHours),
      timelineUnit: row.timelineUnit,
      isSequential: !!row.isSequential,
      status: row.status,
      assignedAt: row.assignedAt,
      completedAt: row.completedAt,
      completedByName: row.completedByName,
      inputData: typeof row.inputData === 'string' && row.inputData ? JSON.parse(row.inputData) : (row.inputData || {})
    }));

    // 2. Extract unique process names for this employee across all their eligible tasks
    const processNamesSet = new Set<string>();
    let actionNeeded = 0;
    let pending = 0;
    let completed = 0;

    allMyTasks.forEach((t) => {
      if (t.managerName) processNamesSet.add(t.managerName);
      if (t.status === "In Progress") actionNeeded++;
      else if (t.status === "Pending") pending++;
      else if (t.status === "Completed" || t.status === "Skipped") completed++;
    });

    // 3. Filter by workflow status tab
    let filtered = allMyTasks;
    if (statusFilter === "under_process") {
      filtered = filtered.filter((t) => t.status === "In Progress");
    } else if (statusFilter === "pending") {
      filtered = filtered.filter((t) => t.status === "Pending");
    } else if (statusFilter === "completed") {
      filtered = filtered.filter((t) => t.status === "Completed" || t.status === "Skipped");
    } // "all" retains all tasks

    // 4. Filter by process dropdown if selected
    if (processFilter) {
      filtered = filtered.filter((t) => t.managerName === processFilter);
    }

    // 5. Filter by search query if provided
    if (search) {
      filtered = filtered.filter((t) =>
        (t.referenceTitle && t.referenceTitle.toLowerCase().includes(search)) ||
        (t.stepName && t.stepName.toLowerCase().includes(search)) ||
        (t.managerName && t.managerName.toLowerCase().includes(search))
      );
    }

    // 6. Paginate results
    const totalItems = filtered.length;
    const totalPages = Math.ceil(totalItems / pageSize) || 1;
    const safePage = Math.min(Math.max(1, page), totalPages);
    const startIndex = (safePage - 1) * pageSize;
    const paginatedItems = filtered.slice(startIndex, startIndex + pageSize);

    return {
      items: paginatedItems,
      totalItems,
      page: safePage,
      pageSize,
      totalPages,
      counts: {
        actionNeeded,
        pending,
        completed,
        total: allMyTasks.length,
      },
      processNames: Array.from(processNamesSet).sort(),
    };
  }

  async getInstancesByManagerId(fmsManagerId: string, employeeId?: string | null, isAdmin?: boolean) {
    const query = `
      SELECT
        fi.id as instanceId,
        fi.creator_id as creatorId,
        fi.task_owner_id as taskOwnerId,
        fi.reference_title as referenceTitle,
        fi.status as instanceStatus,
        fi.created_at as createdAt,
        fi.form_data as formData,
        e.full_name as creatorName,
        task_owner.full_name as taskOwnerName,
        fis.id as stepId,
        fis.fms_step_id as fmsStepId,
        fs.step_name as stepName,
        fs.sequence_order as sequenceOrder,
        fs.doer_employee_ids as doerEmployeeIds,
        fis.status as stepStatus,
        fis.input_data as inputData,
        fis.completed_at as completedAt,
        fis.completed_by as completedBy,
        ce.full_name as completedByName
      FROM fms_instances fi
      LEFT JOIN employees e ON fi.creator_id = e.id
      LEFT JOIN employees task_owner ON fi.task_owner_id = task_owner.id
      LEFT JOIN fms_instance_steps fis ON fi.id = fis.instance_id
      LEFT JOIN fms_steps fs ON fis.fms_step_id = fs.id
      LEFT JOIN employees ce ON fis.completed_by = ce.id
      WHERE fi.fms_manager_id = ?
      ORDER BY fi.created_at DESC, fs.sequence_order ASC
    `;
    const [rows] = await this.dbPool.query(query, [fmsManagerId]);

    // Group by instance
    const instancesMap = new Map<string, any>();
    const allocatedInstances = new Set<string>();

    for (const row of rows) {
      if (!instancesMap.has(row.instanceId)) {
        instancesMap.set(row.instanceId, {
          id: row.instanceId,
          creatorId: row.creatorId,
          taskOwnerId: row.taskOwnerId,
          taskOwnerName: row.taskOwnerName || null,
          referenceTitle: row.referenceTitle,
          status: row.instanceStatus,
          createdAt: row.createdAt,
          creatorName: row.creatorName || "System / Unassigned",
          formData: row.formData ? (typeof row.formData === 'string' ? JSON.parse(row.formData) : row.formData) : {},
          steps: []
        });
      }

      if (employeeId && (row.creatorId === employeeId || row.taskOwnerId === employeeId)) {
        allocatedInstances.add(row.instanceId);
      }

      if (row.stepId) {
        let doers: any[] = [];
        try {
          doers = typeof row.doerEmployeeIds === 'string' ? JSON.parse(row.doerEmployeeIds) : (row.doerEmployeeIds || []);
        } catch (_e) {
          doers = [];
        }
        if (!Array.isArray(doers)) doers = [];

        if (employeeId && (doers.includes(employeeId) || row.completedBy === employeeId)) {
          allocatedInstances.add(row.instanceId);
        }

        let parsedInputData = {};
        try {
          parsedInputData = typeof row.inputData === 'string' && row.inputData ? JSON.parse(row.inputData) : (row.inputData || {});
        } catch (e) {
          parsedInputData = {};
        }

        instancesMap.get(row.instanceId).steps.push({
          id: row.stepId,
          fmsStepId: row.fmsStepId,
          stepName: row.stepName,
          sequenceOrder: row.sequenceOrder,
          status: row.stepStatus,
          inputData: parsedInputData,
          completedAt: row.completedAt,
          completedBy: row.completedBy,
          completedByName: row.completedByName
        });
      }
    }

    if (isAdmin) {
      return Array.from(instancesMap.values());
    }

    return Array.from(instancesMap.values()).filter(inst => allocatedInstances.has(inst.id));
  }

  async completeStep(employeeId: string, instanceStepId: string, dto: CompleteFmsStepDto) {
    // Check step details
    const [rows] = await this.dbPool.query(`
      SELECT fis.*, fs.step_name, fs.sequence_order, fs.doer_employee_ids, fi.fms_manager_id, fi.creator_id, fi.task_owner_id, fi.reference_title, fi.form_data
      FROM fms_instance_steps fis
      JOIN fms_steps fs ON fis.fms_step_id = fs.id
      JOIN fms_instances fi ON fis.instance_id = fi.id
      WHERE fis.id = ?
    `, [instanceStepId]);

    if (rows.length === 0) throw new Error("Instance step not found");
    const step = rows[0];

    // Authorization check
    let isAuthorized = false;
    let doers: string[] = [];
    try {
      doers = typeof step.doer_employee_ids === 'string' ? JSON.parse(step.doer_employee_ids) : step.doer_employee_ids;
    } catch (_e) {
      /* ignore JSON parse error */
    }

    if (!Array.isArray(doers)) doers = [];
    const isCreatorStep = doers.length === 0;

    const [empUserRows] = await this.dbPool.query(
      "SELECT user_id FROM employees WHERE id = ?",
      [employeeId]
    );
    const linkedUserId = empUserRows[0]?.user_id;

    const effectiveOwner = creatorTaskOwner(step.creator_id, step.task_owner_id, step.status, step.completed_by);
    if (isCreatorStep && (effectiveOwner === employeeId || (linkedUserId && effectiveOwner === linkedUserId))) {
      isAuthorized = true;
    } else if (
      doers.includes(employeeId) ||
      (linkedUserId && doers.includes(linkedUserId))
    ) {
      isAuthorized = true;
    }

    if (!isAuthorized) {
      const [userRows] = await this.dbPool.query(`
        SELECT u.id, r.name as role_name
        FROM users u
        LEFT JOIN user_roles ur ON u.id = ur.user_id
        LEFT JOIN roles r ON ur.role_id = r.id
        LEFT JOIN employees e ON e.user_id = u.id
        WHERE e.id = ? OR u.id = ?
      `, [employeeId, employeeId]);

      const hasAdminRole = userRows.some((r: any) =>
        r.role_name === 'System Admin' || r.role_name === 'Super Admin' || r.role_name === 'Admin' || r.role_name === 'CEO' || r.role_name === 'Director' || r.role_name === 'HOD'
      );
      if (hasAdminRole) {
        isAuthorized = true;
      }
    }

    if (!isAuthorized) {
      throw new Error("You are not authorized to complete this step");
    }

    let newStatus = dto.inputData?.status || 'Completed';
    if (
      newStatus === 'Not Applicable' ||
      newStatus === 'not_applicable' ||
      newStatus === 'N/A' ||
      newStatus === 'na' ||
      newStatus === 'Skipped'
    ) {
      newStatus = 'Skipped';
    }

    // Preserve any existing notes saved on this step and append completion comments if provided
    let existingInputData: any = {};
    try {
      existingInputData = typeof step.input_data === 'string' && step.input_data ? JSON.parse(step.input_data) : (step.input_data || {});
    } catch {
      existingInputData = {};
    }
    const existingNotes: any[] = Array.isArray(existingInputData.notes) ? [...existingInputData.notes] : [];
    const incomingComment = String(dto.inputData?.comments || "").trim();
    if (incomingComment) {
      const [authorRows] = await this.dbPool.query(
        "SELECT full_name FROM employees WHERE id = ? LIMIT 1",
        [employeeId]
      );
      const authorName = authorRows?.[0]?.full_name || "User";
      existingNotes.push({
        id: uuidv4(),
        text: incomingComment,
        authorId: employeeId,
        authorName,
        createdAt: new Date().toISOString(),
      });
    }
    const mergedInputData = {
      ...existingInputData,
      ...(dto.inputData || {}),
      ...(incomingComment ? { comments: incomingComment } : {}),
      notes: existingNotes,
    };

    // Mark updated
    await this.dbPool.query(
      "UPDATE fms_instance_steps SET status = ?, completed_by = ?, input_data = ?, completed_at = UTC_TIMESTAMP() WHERE id = ?",
      [newStatus, employeeId, JSON.stringify(mergedInputData), instanceStepId]
    );

    // If orderType is provided in inputData, persist it to fms_instances.form_data so the entire process remembers it
    if (dto.inputData?.orderType) {
      let existingFormData: any = {};
      try {
        existingFormData = typeof step.form_data === 'string' && step.form_data ? JSON.parse(step.form_data) : (step.form_data || {});
      } catch (_e) {
        existingFormData = {};
      }
      const updatedFormData = { ...existingFormData, orderType: dto.inputData.orderType };
      await this.dbPool.query(
        "UPDATE fms_instances SET form_data = ? WHERE id = ?",
        [JSON.stringify(updatedFormData), step.instance_id]
      );
    }

    // Hardcoded automatic step skipping logic has been removed as per user requirement.
    // Every step will go to the concerned user, and they can select "Yes" or "Not Applicable" manually.


    // Find newly actionable steps dependent on this completed step
    const actionableStepIds = await this._computeActionableSteps(step.instance_id);
    if (actionableStepIds.length > 0) {
      const placeholders = actionableStepIds.map(() => '?').join(',');
      await this.dbPool.query(`UPDATE fms_instance_steps SET status = 'In Progress' WHERE id IN (${placeholders})`, actionableStepIds);

      const [actionableSteps] = await this.dbPool.query(`
        SELECT fis.id as instanceStepId, fs.step_name as stepName, fs.doer_employee_ids as doerEmployeeIds, fi.creator_id as creatorId, fi.task_owner_id as taskOwnerId, fm.name as managerName
        FROM fms_instance_steps fis
        JOIN fms_instances fi ON fis.instance_id = fi.id
        JOIN fms_steps fs ON fis.fms_step_id = fs.id
        JOIN fms_managers fm ON fi.fms_manager_id = fm.id
        WHERE fis.id IN (${placeholders})
      `, actionableStepIds);

      for (const aStep of actionableSteps) {
        await this.notifyDoers(aStep);
      }
    }

    // Check if all steps are done/skipped
    const [pendingSteps] = await this.dbPool.query(
      "SELECT id FROM fms_instance_steps WHERE instance_id = ? AND status IN ('Pending', 'In Progress')",
      [step.instance_id]
    );
    if (pendingSteps.length === 0) {
      await this.dbPool.query("UPDATE fms_instances SET status = 'Completed' WHERE id = ?", [step.instance_id]);

      // FMS Workflow Chaining
      const [managerRows] = await this.dbPool.query("SELECT name FROM fms_managers WHERE id = ?", [step.fms_manager_id]);
      const managerName = managerRows[0]?.name;

      if (managerName === 'BUYER ORDER TO CARTON ORDER') {
        const [targetRows] = await this.dbPool.query("SELECT id FROM fms_managers WHERE name = 'FINISHED PRODUCTS TO DELIVERY'");
        if (targetRows.length > 0) {
          const formData = typeof step.form_data === 'string' ? JSON.parse(step.form_data) : step.form_data;
          await this.startFmsInstance(targetRows[0].id, {
            referenceTitle: step.reference_title,
            formData,
            creatorId: step.creator_id,
            taskOwnerId: step.task_owner_id || undefined
          });
        }
      } else if (managerName === 'FINISHED PRODUCTS TO DELIVERY') {
        const [targetRows] = await this.dbPool.query("SELECT id FROM fms_managers WHERE name = 'DELIVERY TO CLEARANCE'");
        if (targetRows.length > 0) {
          const formData = typeof step.form_data === 'string' ? JSON.parse(step.form_data) : step.form_data;
          await this.startFmsInstance(targetRows[0].id, {
            referenceTitle: step.reference_title,
            formData,
            creatorId: step.creator_id,
            taskOwnerId: step.task_owner_id || undefined
          });
        }
      }
    }

    return { message: "Step completed" };
  }

  async addStepNote(employeeId: string, instanceStepId: string, noteText: string) {
    const trimmed = String(noteText || "").trim();
    if (!trimmed) {
      throw new Error("Note text is required");
    }

    const [rows] = await this.dbPool.query(`
      SELECT fis.*, fs.step_name, fs.doer_employee_ids, fi.creator_id, fi.task_owner_id
      FROM fms_instance_steps fis
      JOIN fms_steps fs ON fis.fms_step_id = fs.id
      JOIN fms_instances fi ON fis.instance_id = fi.id
      WHERE fis.id = ?
    `, [instanceStepId]);

    if (rows.length === 0) throw new Error("Instance step not found");
    const step = rows[0];

    // Authorization check: doer, creator (for creator steps), or Admin/Management
    let isAuthorized = false;
    let doers: string[] = [];
    try {
      doers = typeof step.doer_employee_ids === 'string' ? JSON.parse(step.doer_employee_ids) : (step.doer_employee_ids || []);
    } catch {
      doers = [];
    }
    if (!Array.isArray(doers)) doers = [];

    const [empRows] = await this.dbPool.query(
      "SELECT id, user_id, full_name FROM employees WHERE id = ? OR user_id = ? LIMIT 1",
      [employeeId, employeeId]
    );
    const resolvedEmpId = empRows?.[0]?.id || employeeId;
    const linkedUserId = empRows?.[0]?.user_id || null;
    const authorName = empRows?.[0]?.full_name || "Admin";

    const isCreatorStep = doers.length === 0;
    if (
      (isCreatorStep && (creatorTaskOwner(step.creator_id, step.task_owner_id, step.status, step.completed_by) === resolvedEmpId || (linkedUserId && creatorTaskOwner(step.creator_id, step.task_owner_id, step.status, step.completed_by) === linkedUserId))) ||
      doers.includes(resolvedEmpId) ||
      (linkedUserId && doers.includes(linkedUserId))
    ) {
      isAuthorized = true;
    }

    if (!isAuthorized) {
      const [userRows] = await this.dbPool.query(`
        SELECT u.id, u.email, r.name as role_name, desig.title as designation_title
        FROM users u
        LEFT JOIN user_roles ur ON u.id = ur.user_id
        LEFT JOIN roles r ON ur.role_id = r.id
        LEFT JOIN employees e ON e.user_id = u.id OR e.id = u.id
        LEFT JOIN designations desig ON e.designation_id = desig.id
        WHERE e.id = ? OR u.id = ?
      `, [resolvedEmpId, linkedUserId || employeeId]);

      const hasAdminRole = userRows.some((r: any) => {
        const roleName = (r.role_name || '').toLowerCase();
        const desigTitle = (r.designation_title || '').toLowerCase();
        const email = (r.email || '').toLowerCase();
        return (
          email === 'admin@liinexus.com' ||
          roleName.includes('admin') || roleName.includes('management') ||
          roleName === 'ceo' || roleName === 'director' || roleName === 'hod' ||
          desigTitle.includes('admin') || desigTitle.includes('management')
        );
      });
      if (hasAdminRole) isAuthorized = true;
    }

    if (!isAuthorized) {
      throw new Error("You are not authorized to add a note to this step");
    }

    let existingInputData: any = {};
    try {
      existingInputData = typeof step.input_data === 'string' && step.input_data ? JSON.parse(step.input_data) : (step.input_data || {});
    } catch {
      existingInputData = {};
    }

    const notes: any[] = Array.isArray(existingInputData.notes) ? [...existingInputData.notes] : [];
    // Backfill legacy single comment into notes array if it wasn't migrated yet
    if (notes.length === 0 && existingInputData.comments && String(existingInputData.comments).trim()) {
      notes.push({
        id: uuidv4(),
        text: String(existingInputData.comments).trim(),
        authorId: step.completed_by || null,
        authorName: "Previous Note",
        createdAt: step.completed_at || step.created_at || new Date().toISOString(),
      });
    }

    const newNote = {
      id: uuidv4(),
      text: trimmed,
      authorId: resolvedEmpId,
      authorName,
      createdAt: new Date().toISOString(),
    };
    notes.push(newNote);

    const updatedInputData = {
      ...existingInputData,
      comments: trimmed,
      notes,
    };

    await this.dbPool.query(
      "UPDATE fms_instance_steps SET input_data = ? WHERE id = ?",
      [JSON.stringify(updatedInputData), instanceStepId]
    );

    return { note: newNote, notes, inputData: updatedInputData };
  }

  async updateStepNote(employeeId: string, instanceStepId: string, noteId: string, noteText: string) {
    const trimmed = String(noteText || "").trim();
    if (!trimmed) {
      throw new Error("Note text is required");
    }

    const [rows] = await this.dbPool.query(`
      SELECT fis.*, fs.doer_employee_ids, fi.creator_id, fi.task_owner_id
      FROM fms_instance_steps fis
      JOIN fms_steps fs ON fis.fms_step_id = fs.id
      JOIN fms_instances fi ON fis.instance_id = fi.id
      WHERE fis.id = ?
    `, [instanceStepId]);

    if (rows.length === 0) throw new Error("Instance step not found");
    const step = rows[0];

    let isAuthorized = false;
    let doers: string[] = [];
    try {
      doers = typeof step.doer_employee_ids === 'string' ? JSON.parse(step.doer_employee_ids) : (step.doer_employee_ids || []);
    } catch {
      doers = [];
    }
    if (!Array.isArray(doers)) doers = [];

    const [empRows] = await this.dbPool.query(
      "SELECT id, user_id FROM employees WHERE id = ? OR user_id = ? LIMIT 1",
      [employeeId, employeeId]
    );
    const resolvedEmpId = empRows?.[0]?.id || employeeId;
    const linkedUserId = empRows?.[0]?.user_id || null;

    const isCreatorStep = doers.length === 0;
    if (
      (isCreatorStep && (creatorTaskOwner(step.creator_id, step.task_owner_id, step.status, step.completed_by) === resolvedEmpId || (linkedUserId && creatorTaskOwner(step.creator_id, step.task_owner_id, step.status, step.completed_by) === linkedUserId))) ||
      doers.includes(resolvedEmpId) ||
      (linkedUserId && doers.includes(linkedUserId))
    ) {
      isAuthorized = true;
    }

    if (!isAuthorized) {
      const [userRows] = await this.dbPool.query(`
        SELECT u.id, u.email, r.name as role_name, desig.title as designation_title
        FROM users u
        LEFT JOIN user_roles ur ON u.id = ur.user_id
        LEFT JOIN roles r ON ur.role_id = r.id
        LEFT JOIN employees e ON e.user_id = u.id OR e.id = u.id
        LEFT JOIN designations desig ON e.designation_id = desig.id
        WHERE e.id = ? OR u.id = ?
      `, [resolvedEmpId, linkedUserId || employeeId]);

      const hasAdminRole = userRows.some((r: any) => {
        const roleName = (r.role_name || '').toLowerCase();
        const desigTitle = (r.designation_title || '').toLowerCase();
        const email = (r.email || '').toLowerCase();
        return (
          email === 'admin@liinexus.com' ||
          roleName.includes('admin') || roleName.includes('management') ||
          roleName === 'ceo' || roleName === 'director' || roleName === 'hod' ||
          desigTitle.includes('admin') || desigTitle.includes('management')
        );
      });
      if (hasAdminRole) isAuthorized = true;
    }

    if (!isAuthorized) {
      throw new Error("You are not authorized to edit this note");
    }

    let existingInputData: any = {};
    try {
      existingInputData = typeof step.input_data === 'string' && step.input_data ? JSON.parse(step.input_data) : (step.input_data || {});
    } catch {
      existingInputData = {};
    }

    const notes: any[] = Array.isArray(existingInputData.notes) ? [...existingInputData.notes] : [];
    const targetIdx = notes.findIndex((n) => n.id === noteId);
    if (targetIdx === -1) {
      // Fallback for legacy single comment note without an id
      if (notes.length === 0 && existingInputData.comments) {
        notes.push({
          id: noteId || uuidv4(),
          text: trimmed,
          authorId: resolvedEmpId,
          authorName: "Updated",
          createdAt: step.completed_at || new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
      } else {
        throw new Error("Note not found");
      }
    } else {
      notes[targetIdx] = {
        ...notes[targetIdx],
        text: trimmed,
        updatedAt: new Date().toISOString(),
      };
    }

    const latestText = notes.length > 0 ? notes[notes.length - 1].text : trimmed;
    const updatedInputData = {
      ...existingInputData,
      comments: latestText,
      notes,
    };

    await this.dbPool.query(
      "UPDATE fms_instance_steps SET input_data = ? WHERE id = ?",
      [JSON.stringify(updatedInputData), instanceStepId]
    );

    return { notes, inputData: updatedInputData };
  }

  async deleteInstance(instanceId: string) {
    // Delete steps first
    await this.dbPool.query("DELETE FROM fms_instance_steps WHERE instance_id = ?", [instanceId]);
    // Delete instance
    const [result] = await this.dbPool.query("DELETE FROM fms_instances WHERE id = ?", [instanceId]);

    if (result.affectedRows === 0) {
      throw new Error("Instance not found");
    }

    return { message: "Instance deleted successfully" };
  }
}
