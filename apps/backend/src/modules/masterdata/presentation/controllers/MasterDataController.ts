import { expandLegacyMenuRoles, isCrudSystemAdmin } from "../../../../shared/utils/moduleCrud";
import { Request, Response } from "express";
import * as XLSX from "xlsx";
import { MasterDataService } from "../../application/services/MasterDataService";

export class MasterDataController {
  constructor(private readonly service: MasterDataService) {}

  // Wood Types
  async getWoodTypes(req: Request, res: Response) {
    const data = await this.service.getWoodTypes();
    res.json({ success: true, data });
  }

  async createWoodType(req: Request, res: Response) {
    const data = await this.service.createWoodType(req.body.name);
    res.json({ success: true, data });
  }

  async updateWoodType(req: Request, res: Response) {
    const data = await this.service.updateWoodType(req.params.id, req.body.name, req.body.status);
    res.json({ success: true, data });
  }

  async deleteWoodType(req: Request, res: Response) {
    await this.service.deleteWoodType(req.params.id);
    res.json({ success: true });
  }

  // Priorities
  async getPriorities(req: Request, res: Response) {
    const data = await this.service.getPriorities();
    res.json({ success: true, data });
  }

  async createPriority(req: Request, res: Response) {
    const data = await this.service.createPriority(req.body.name, req.body.colorCode);
    res.json({ success: true, data });
  }

  async updatePriority(req: Request, res: Response) {
    const data = await this.service.updatePriority(req.params.id, req.body.name, req.body.colorCode, req.body.status);
    res.json({ success: true, data });
  }

  async deletePriority(req: Request, res: Response) {
    await this.service.deletePriority(req.params.id);
    res.json({ success: true });
  }

  // Buyers
  async getBuyers(req: Request, res: Response) {
    const data = await this.service.getBuyers();
    const user = (req as any).user;
    const canViewPrivateProfile = isCrudSystemAdmin(user) || (user?.roles || []).some((role:string)=>["admin","management","management executive"].includes(role.toLowerCase().trim())) || expandLegacyMenuRoles(user?.roles || []).some(role=>role === "Menu: Buyer Creation" || role.startsWith("Menu: Buyer Creation -> "));
    const privateFields = new Set(["pan_number","gst_number","aadhar_number","bank_account_number","bank_name","bank_address","account_holder_name","branch_name","ifsc_swift_code","iban_routing_no"]);
    const visible = canViewPrivateProfile ? data : data.map((buyer:any)=>Object.fromEntries(Object.entries(buyer).filter(([key])=>!privateFields.has(key))));
    res.json({ success: true, data:visible });
  }

  private extractBuyerPayload(body: any) {
    const pick = (...keys: string[]) => {
      for (const k of keys) {
        if (body[k] !== undefined && body[k] !== "") return body[k];
      }
      return null;
    };
    const payload: Record<string, any> = {
      name: String(body.name || "").trim(),
      buyer_code: pick("buyer_code", "buyerCode"),
      alias_name: pick("alias_name", "aliasName"),
      country: pick("country"),
      state: pick("state"),
      buyer_type: pick("buyer_type", "buyerType"),
      currency: pick("currency"),
      payment_terms: pick("payment_terms", "paymentTerms"),
      contact_person: pick("contact_person", "contactPerson"),
      mobile_number: pick("mobile_number", "mobileNumber"),
      buyer_email: pick("buyer_email", "buyerEmail"),
      shipping_email: pick("shipping_email", "shippingEmail"),
      address: pick("address"),
      dc: pick("dc"),
      pan_number: pick("pan_number", "panNumber"),
      gst_number: pick("gst_number", "gstNumber"),
      aadhar_number: pick("aadhar_number", "aadharNumber"),
      bank_account_number: pick("bank_account_number", "bankAccountNumber"),
      bank_name: pick("bank_name", "bankName"),
      bank_address: pick("bank_address", "bankAddress"),
      account_holder_name: pick("account_holder_name", "accountHolderName"),
      branch_name: pick("branch_name", "branchName"),
      ifsc_swift_code: pick("ifsc_swift_code", "ifscSwiftCode"),
      iban_routing_no: pick("iban_routing_no", "ibanRoutingNo"),
    };
    for (const key of Object.keys(payload)) {
      const camel = key.replace(/_([a-z])/g, (_match, letter) => letter.toUpperCase());
      if (!(key in body) && !(camel in body)) delete payload[key];
    }
    return payload as { name: string; [key: string]: any };
  }

  async createBuyer(req: Request, res: Response) {
    const payload = this.extractBuyerPayload(req.body);
    const data = await this.service.createBuyer(payload);
    res.json({ success: true, data });
  }

  async updateBuyer(req: Request, res: Response) {
    const payload = this.extractBuyerPayload(req.body);
    const data = await this.service.updateBuyer(req.params.id, payload);
    res.json({ success: true, data });
  }

  async deleteBuyer(req: Request, res: Response) {
    await this.service.deleteBuyer(req.params.id);
    res.json({ success: true });
  }

  async importBuyers(req: Request, res: Response) {
    const file = req.file;
    if (!file) {
      res.status(400).json({ success: false, error: "No file uploaded" });
      return;
    }

    const workbook = XLSX.read(file.buffer, { type: "buffer" });
    const sheetName = workbook.SheetNames[0];
    const data = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { raw: false, defval: "" });

    let count = 0;
    for (const rawRow of data as any[]) {
      const normalized: Record<string, any> = {};
      for (const [k, v] of Object.entries(rawRow || {})) {
        normalized[String(k).trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "")] = v;
      }
      const pick = (...keys: string[]) => {
        for (const k of keys) {
          const val = normalized[k];
          if (val !== undefined && val !== null && String(val).trim() !== "") {
            return String(val).trim();
          }
        }
        return null;
      };
      const name = pick("buyer_name", "name", "party_name", "customer_name", "buyer");
      if (name) {
        await this.service.createBuyer({
          name,
          buyer_code: pick("buyer_code", "code", "customer_code"),
          alias_name: pick("alias_name", "alias", "short_name"),
          country: pick("country", "country_name"),
          state: pick("state", "state_name", "province"),
          buyer_type: pick("buyer_type", "type"),
          currency: pick("currency", "curr"),
          payment_terms: pick("payment_terms", "payment_term", "terms"),
          contact_person: pick("contact_person", "contact_name", "contact"),
          mobile_number: pick("mobile_number", "mobile", "phone", "phone_number", "contact_no"),
          buyer_email: pick("buyer_email", "email", "email_id", "mail"),
          shipping_email: pick("shipping_email", "shipping_mail", "logistics_email"),
          address: pick("address", "billing_address", "full_address"),
          dc: pick("dc", "distribution_center", "delivery_code"),
          pan_number: pick("pan_number", "pan", "pan_no"),
          gst_number: pick("gst_number", "gst", "gst_no", "gstin"),
          aadhar_number: pick("aadhar_number", "aadhar", "aadhaar", "aadhar_no"),
          bank_account_number: pick("bank_account_number", "account_number", "account_no", "bank_ac_no"),
          bank_name: pick("bank_name", "bank"),
          bank_address: pick("bank_address"),
          account_holder_name: pick("account_holder_name", "beneficiary_name", "holder_name"),
          branch_name: pick("branch_name", "branch"),
          ifsc_swift_code: pick("ifsc_swift_code", "ifsc_code", "ifsc", "swift_code", "swift", "bic"),
          iban_routing_no: pick("iban_routing_no", "iban", "routing_no", "routing_number"),
        });
        count++;
      }
    }
    res.json({ success: true, count });
  }

  // UOMs
  async getUoms(_req: Request, res: Response) {
    const data = await this.service.getUoms();
    res.json({ success: true, data });
  }

  async createUom(req: Request, res: Response) {
    const data = await this.service.createUom(req.body.name);
    res.json({ success: true, data });
  }

  async updateUom(req: Request, res: Response) {
    const data = await this.service.updateUom(req.params.id, req.body.name);
    res.json({ success: true, data });
  }

  async deleteUom(req: Request, res: Response) {
    await this.service.deleteUom(req.params.id);
    res.json({ success: true });
  }

  // HODs
  async getHods(_req: Request, res: Response) {
    const data = await this.service.getHods();
    res.json({ success: true, data });
  }

  async createHod(req: Request, res: Response) {
    const data = await this.service.createHod(req.body.name);
    res.json({ success: true, data });
  }

  async updateHod(req: Request, res: Response) {
    const data = await this.service.updateHod(req.params.id, req.body.name);
    res.json({ success: true, data });
  }

  async deleteHod(req: Request, res: Response) {
    await this.service.deleteHod(req.params.id);
    res.json({ success: true });
  }

  // QC Names
  async getQcNames(_req: Request, res: Response) {
    const data = await this.service.getQcNames();
    res.json({ success: true, data });
  }

  async createQcName(req: Request, res: Response) {
    const data = await this.service.createQcName(req.body.name);
    res.json({ success: true, data });
  }

  async updateQcName(req: Request, res: Response) {
    const data = await this.service.updateQcName(req.params.id, req.body.name);
    res.json({ success: true, data });
  }

  async deleteQcName(req: Request, res: Response) {
    await this.service.deleteQcName(req.params.id);
    res.json({ success: true });
  }

  // Merchants
  async getMerchants(_req: Request, res: Response) {
    const data = await this.service.getMerchants();
    res.json({ success: true, data });
  }

  async createMerchant(req: Request, res: Response) {
    const data = await this.service.createMerchant(req.body.name, req.body.status);
    res.json({ success: true, data });
  }

  async updateMerchant(req: Request, res: Response) {
    const data = await this.service.updateMerchant(req.params.id, req.body.name, req.body.status);
    res.json({ success: true, data });
  }

  async deleteMerchant(req: Request, res: Response) {
    await this.service.deleteMerchant(req.params.id);
    res.json({ success: true });
  }

  // Finish Codes
  async getFinishCodes(req: Request, res: Response) {
    const data = await this.service.getFinishCodes();
    res.json({ success: true, data });
  }

  async createFinishCode(req: Request, res: Response) {
    const data = await this.service.createFinishCode(req.body.code, req.body.name);
    res.json({ success: true, data });
  }

  async updateFinishCode(req: Request, res: Response) {
    const data = await this.service.updateFinishCode(req.params.id, req.body.code, req.body.name);
    res.json({ success: true, data });
  }

  async deleteFinishCode(req: Request, res: Response) {
    await this.service.deleteFinishCode(req.params.id);
    res.json({ success: true });
  }

  // Hardware And Accessories
  async getHardwareAccessories(_req: Request, res: Response) {
    const data = await this.service.getHardwareAccessories();
    res.json({ success: true, data });
  }

  async createHardwareAccessory(req: Request, res: Response) {
    const data = await this.service.createHardwareAccessory({
      id: req.body.id,
      itemCode: req.body.itemCode ?? req.body.item_code,
      itemName: req.body.itemName ?? req.body.item_name,
      category: req.body.category || "Hardware",
      sizeSpec: req.body.sizeSpec ?? req.body.size_spec ?? null,
      materialFinish: req.body.materialFinish ?? req.body.material_finish ?? null,
      uom: req.body.uom || "Pc",
      rate: Number(req.body.rate ?? 0),
      status: req.body.status || "active",
    });
    res.json({ success: true, data });
  }

  async updateHardwareAccessory(req: Request, res: Response) {
    const data = await this.service.updateHardwareAccessory(req.params.id, {
      itemCode: req.body.itemCode ?? req.body.item_code,
      itemName: req.body.itemName ?? req.body.item_name,
      category: req.body.category || "Hardware",
      sizeSpec: req.body.sizeSpec ?? req.body.size_spec ?? null,
      materialFinish: req.body.materialFinish ?? req.body.material_finish ?? null,
      uom: req.body.uom || "Pc",
      rate: Number(req.body.rate ?? 0),
      status: req.body.status || "active",
    });
    res.json({ success: true, data });
  }

  async deleteHardwareAccessory(req: Request, res: Response) {
    await this.service.deleteHardwareAccessory(req.params.id);
    res.json({ success: true });
  }

  // Wood Thickness Prices
  async getWoodThicknessPrices(_req: Request, res: Response) {
    const data = await this.service.getWoodThicknessPrices();
    res.json({ success: true, data });
  }

  async createWoodThicknessPrice(req: Request, res: Response) {
    const data = await this.service.createWoodThicknessPrice({
      id: req.body.id,
      woodType: req.body.woodType ?? req.body.wood_type,
      thickness: String(req.body.thickness ?? ""),
      thicknessUom: req.body.thicknessUom ?? req.body.thickness_uom ?? "inch",
      length: String(req.body.length ?? ""),
      lengthUom: req.body.lengthUom ?? req.body.length_uom ?? "feet",
      ratePerCft: Number(req.body.ratePerCft ?? req.body.rate_per_cft ?? 0),
      status: req.body.status || "active",
    });
    res.json({ success: true, data });
  }

  async updateWoodThicknessPrice(req: Request, res: Response) {
    const data = await this.service.updateWoodThicknessPrice(req.params.id, {
      woodType: req.body.woodType ?? req.body.wood_type,
      thickness: String(req.body.thickness ?? ""),
      thicknessUom: req.body.thicknessUom ?? req.body.thickness_uom ?? "inch",
      length: String(req.body.length ?? ""),
      lengthUom: req.body.lengthUom ?? req.body.length_uom ?? "feet",
      ratePerCft: Number(req.body.ratePerCft ?? req.body.rate_per_cft ?? 0),
      status: req.body.status || "active",
    });
    res.json({ success: true, data });
  }

  async deleteWoodThicknessPrice(req: Request, res: Response) {
    await this.service.deleteWoodThicknessPrice(req.params.id);
    res.json({ success: true });
  }

  // Wood Part Names
  async getWoodPartNames(_req: Request, res: Response) {
    const data = await this.service.getWoodPartNames();
    res.json({ success: true, data });
  }

  async createWoodPartName(req: Request, res: Response) {
    const data = await this.service.createWoodPartName({
      id: req.body.id,
      partCode: req.body.partCode ?? req.body.part_code ?? req.body.code,
      partName: req.body.partName ?? req.body.part_name ?? req.body.name,
    });
    res.json({ success: true, data });
  }

  async updateWoodPartName(req: Request, res: Response) {
    const data = await this.service.updateWoodPartName(req.params.id, {
      partCode: req.body.partCode ?? req.body.part_code ?? req.body.code,
      partName: req.body.partName ?? req.body.part_name ?? req.body.name,
    });
    res.json({ success: true, data });
  }

  async deleteWoodPartName(req: Request, res: Response) {
    await this.service.deleteWoodPartName(req.params.id);
    res.json({ success: true });
  }

  // Additional Costs
  async getAdditionalCosts(_req: Request, res: Response) {
    const data = await this.service.getAdditionalCosts();
    res.json({ success: true, data });
  }

  async createAdditionalCost(req: Request, res: Response) {
    const data = await this.service.createAdditionalCost({
      id: req.body.id,
      itemCode: req.body.itemCode ?? req.body.item_code ?? req.body.code,
      itemName: req.body.itemName ?? req.body.item_name ?? req.body.name,
      price: Number(req.body.price ?? req.body.rate ?? 0),
      uom: req.body.uom ?? req.body.unit_of_measure ?? "",
      status: req.body.status || "active",
    });
    res.json({ success: true, data });
  }

  async updateAdditionalCost(req: Request, res: Response) {
    const data = await this.service.updateAdditionalCost(req.params.id, {
      itemCode: req.body.itemCode ?? req.body.item_code ?? req.body.code,
      itemName: req.body.itemName ?? req.body.item_name ?? req.body.name,
      price: Number(req.body.price ?? req.body.rate ?? 0),
      uom: req.body.uom ?? req.body.unit_of_measure ?? "",
      status: req.body.status || "active",
    });
    res.json({ success: true, data });
  }

  async deleteAdditionalCost(req: Request, res: Response) {
    await this.service.deleteAdditionalCost(req.params.id);
    res.json({ success: true });
  }

  // MDF Prices
  async getMdfPrices(_req: Request, res: Response) {
    const data = await this.service.getMdfPrices();
    res.json({ success: true, data });
  }

  async createMdfPrice(req: Request, res: Response) {
    const data = await this.service.createMdfPrice({
      id: req.body.id,
      mdfType: req.body.mdfType ?? req.body.mdf_type ?? "",
      sheetSize: req.body.sheetSize ?? req.body.sheet_size ?? "",
      thickness: String(req.body.thickness ?? ""),
      price: Number(req.body.price ?? req.body.rate ?? 0),
      uom: req.body.uom ?? req.body.unit_of_measure ?? "",
      status: req.body.status || "active",
    });
    res.json({ success: true, data });
  }

  async updateMdfPrice(req: Request, res: Response) {
    const data = await this.service.updateMdfPrice(req.params.id, {
      mdfType: req.body.mdfType ?? req.body.mdf_type ?? "",
      sheetSize: req.body.sheetSize ?? req.body.sheet_size ?? "",
      thickness: String(req.body.thickness ?? ""),
      price: Number(req.body.price ?? req.body.rate ?? 0),
      uom: req.body.uom ?? req.body.unit_of_measure ?? "",
      status: req.body.status || "active",
    });
    res.json({ success: true, data });
  }

  async deleteMdfPrice(req: Request, res: Response) {
    await this.service.deleteMdfPrice(req.params.id);
    res.json({ success: true });
  }

  // Factories
  async getFactories(_req: Request, res: Response) {
    const data = await this.service.getFactories();
    res.json({ success: true, data });
  }

  async createFactory(req: Request, res: Response) {
    const data = await this.service.createFactory(req.body.name, req.body.code);
    res.json({ success: true, data });
  }

  async updateFactory(req: Request, res: Response) {
    const data = await this.service.updateFactory(
      req.params.id,
      req.body.name,
      req.body.code,
      req.body.status
    );
    res.json({ success: true, data });
  }

  async deleteFactory(req: Request, res: Response) {
    await this.service.deleteFactory(req.params.id);
    res.json({ success: true });
  }
}
