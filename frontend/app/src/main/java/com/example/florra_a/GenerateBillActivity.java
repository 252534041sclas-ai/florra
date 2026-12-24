package com.example.florra_a;

import android.content.Intent;
import android.os.Bundle;
import android.text.Editable;
import android.text.TextWatcher;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.EditText;
import android.widget.TextView;
import android.widget.Toast;
import android.widget.AutoCompleteTextView;
import android.widget.ArrayAdapter;
import com.example.florra_a.models.Product;
import com.example.florra_a.network.RetrofitClient;
import com.example.florra_a.network.ApiService;
import java.util.ArrayList;
import java.util.List;
import retrofit2.Call;
import retrofit2.Callback;
import retrofit2.Response;

import androidx.appcompat.app.AppCompatActivity;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import org.json.JSONObject;

import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

public class GenerateBillActivity extends AppCompatActivity {

    // TextViews for non-editable fields
    private TextView tvBillNo, tvDate;
    private TextView tvSubtotal, tvGSTAmount, tvDiscountAmount, tvLoadingAmount, tvGrandTotal;

    // EditTexts for inputs
    private EditText etCustomerName, etCustomerPhone, etCustomerAddress;
    private EditText etGST, etDiscount, etLoading;

    // Buttons
    private View btnBack;
    private Button btnGenerateBill, btnAddItem, btnPreviewBill;
    
    // RecyclerView
    private androidx.recyclerview.widget.RecyclerView rvBillItems;
    private BillItemAdapter billItemAdapter;
    private java.util.List<com.example.florra_a.models.BillItem> billItems;

    // Calculation variables
    private double subtotal = 0.0;
    private double gstPercentage = 18.0;
    private double discount = 0.0;
    private double loading = 0.0;
    
    // Product list for search
    private List<Product> allProducts = new ArrayList<>();
    private List<String> productSuggestions = new ArrayList<>();
    private List<String> numberSuggestions = new ArrayList<>();
    private boolean isAutoPopulating = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Watertight restriction: block staff role from opening GenerateBillActivity if not permitted
        com.example.florra_a.utils.SharedPrefManager pref = com.example.florra_a.utils.SharedPrefManager.getInstance(this);
        if ("staff".equalsIgnoreCase(pref.getRole()) && !pref.canAccessBilling()) {
            Toast.makeText(this, "Access Denied: You do not have permission to access billing", Toast.LENGTH_LONG).show();
            finish();
            return;
        }

        super.onCreate(savedInstanceState);

        requestWindowFeature(Window.FEATURE_NO_TITLE);
                // Set status bar to white with dark icons
        // Set status bar to white with dark icons
        if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.M) {
            getWindow().setStatusBarColor(android.graphics.Color.WHITE);
            WindowCompat.setDecorFitsSystemWindows(getWindow(), true);
            WindowInsetsControllerCompat controller = new WindowInsetsControllerCompat(getWindow(), getWindow().getDecorView());
            controller.setAppearanceLightStatusBars(true);
        }

        setContentView(R.layout.activity_generate_bill);

        initViews();
        setListeners();
        calculateTotals();
        fetchProducts();
    }

    private void initViews() {
        // Customer Inputs
        etCustomerName = findViewById(R.id.etCustomerName);
        etCustomerPhone = findViewById(R.id.etCustomerPhone);
        etCustomerAddress = findViewById(R.id.etCustomerAddress);

        // Bill Details
        tvBillNo = findViewById(R.id.tvBillNo);
        tvDate = findViewById(R.id.tvDate);

        // Financials (Read-only)
        tvSubtotal = findViewById(R.id.tvSubtotal);
        tvGSTAmount = findViewById(R.id.tvGSTAmount);
        tvDiscountAmount = findViewById(R.id.tvDiscountAmount);
        tvLoadingAmount = findViewById(R.id.tvLoadingAmount);
        tvGrandTotal = findViewById(R.id.tvGrandTotal);

        // Financial Inputs
        etGST = findViewById(R.id.etGST);
        etDiscount = findViewById(R.id.etDiscount);
        etLoading = findViewById(R.id.etLoading);

        // Buttons
        btnBack = findViewById(R.id.btnBack);
        btnGenerateBill = findViewById(R.id.btnGenerateBill);
        btnPreviewBill = findViewById(R.id.btnPreviewBill);
        btnAddItem = findViewById(R.id.btnAddItem);

        // RecyclerView Setup
        rvBillItems = findViewById(R.id.rvBillItems);
        rvBillItems.setLayoutManager(new androidx.recyclerview.widget.LinearLayoutManager(this));
        billItems = new java.util.ArrayList<>();
        billItemAdapter = new BillItemAdapter(billItems);
        rvBillItems.setAdapter(billItemAdapter);

        // Set initial Bill No and Date
        int randomBillNo = 1000 + new java.util.Random().nextInt(9000);
        tvBillNo.setText("FL-" + randomBillNo);
        tvDate.setText(new java.text.SimpleDateFormat("dd MMM, yyyy", java.util.Locale.getDefault()).format(new java.util.Date()));
    }

    private void setListeners() {

        btnBack.setOnClickListener(v -> onBackPressed());

        btnGenerateBill.setOnClickListener(v -> showPreview());
        
        btnPreviewBill.setOnClickListener(v -> showPreview());
        
        btnAddItem.setOnClickListener(v -> showAddItemDialog());


        etGST.addTextChangedListener(simpleWatcher(value -> {
            gstPercentage = value;
            calculateTotals();
        }));

        etDiscount.addTextChangedListener(simpleWatcher(value -> {
            discount = value;
            calculateTotals();
        }));

        etLoading.addTextChangedListener(simpleWatcher(value -> {
            loading = value;
            calculateTotals();
        }));
    }

    private void showAddItemDialog() {
        android.app.AlertDialog.Builder builder = new android.app.AlertDialog.Builder(this);
        View view = getLayoutInflater().inflate(R.layout.dialog_add_bill_item, null);
        builder.setView(view);

        final AutoCompleteTextView etItemName = view.findViewById(R.id.etItemName);
        final AutoCompleteTextView etItemNo = view.findViewById(R.id.etItemNo);
        final EditText etItemSize = view.findViewById(R.id.etItemSize);
        final EditText etItemQty = view.findViewById(R.id.etItemQty);
        final EditText etItemRate = view.findViewById(R.id.etItemRate);

        // Setup Name AutoComplete (shows ALL products with live substring filtering)
        ArrayAdapter<String> nameAdapter = createContainsAdapter(productSuggestions);
        etItemName.setAdapter(nameAdapter);
        etItemName.setThreshold(0);
        etItemName.setOnClickListener(v -> {
            if (!productSuggestions.isEmpty()) etItemName.showDropDown();
            else fetchProducts();
        });
        etItemName.setOnFocusChangeListener((v, hasFocus) -> {
            if (hasFocus && !productSuggestions.isEmpty()) {
                etItemName.post(etItemName::showDropDown);
            }
        });
        etItemName.setOnItemClickListener((parent, v, position, id) -> {
            String selected = (String) parent.getItemAtPosition(position);
            autoPopulateBySelection(selected, true, etItemName, etItemNo, etItemSize, etItemRate);
            etItemQty.requestFocus();
        });
        etItemName.addTextChangedListener(new SimpleTextWatcher(s -> {
            if (!isAutoPopulating) autoPopulateBySelection(s, true, etItemName, etItemNo, etItemSize, etItemRate);
        }));

        // Setup Number AutoComplete (shows ALL tile numbers with live substring filtering)
        ArrayAdapter<String> noAdapter = createContainsAdapter(numberSuggestions);
        etItemNo.setAdapter(noAdapter);
        etItemNo.setThreshold(0);
        etItemNo.setOnClickListener(v -> {
            if (!numberSuggestions.isEmpty()) etItemNo.showDropDown();
            else fetchProducts();
        });
        etItemNo.setOnFocusChangeListener((v, hasFocus) -> {
            if (hasFocus && !numberSuggestions.isEmpty()) {
                etItemNo.post(etItemNo::showDropDown);
            }
        });
        etItemNo.setOnItemClickListener((parent, v, position, id) -> {
            String selected = (String) parent.getItemAtPosition(position);
            autoPopulateBySelection(selected, false, etItemName, etItemNo, etItemSize, etItemRate);
            etItemQty.requestFocus();
        });
        etItemNo.addTextChangedListener(new SimpleTextWatcher(s -> {
            if (!isAutoPopulating) autoPopulateBySelection(s, false, etItemName, etItemNo, etItemSize, etItemRate);
        }));

        // Refresh product list if not loaded yet
        if (allProducts.isEmpty()) {
            fetchProducts();
        }

        builder.setPositiveButton("Add", null); // Set to null first to override onClick
        builder.setNegativeButton("Cancel", null);

        final android.app.AlertDialog dialog = builder.create();
        dialog.show();

        dialog.getButton(android.app.AlertDialog.BUTTON_POSITIVE).setOnClickListener(v -> {
            String name = etItemName.getText().toString().trim();
            String no = etItemNo.getText().toString().trim();
            String size = etItemSize.getText().toString().trim();
            String qtyStr = etItemQty.getText().toString().trim();
            String rateStr = etItemRate.getText().toString().trim();

            if (name.isEmpty() || qtyStr.isEmpty() || rateStr.isEmpty()) {
                Toast.makeText(GenerateBillActivity.this, "Please fill required fields", Toast.LENGTH_SHORT).show();
                return;
            }

            int qty = Integer.parseInt(qtyStr);
            double rate = Double.parseDouble(rateStr);
            double amount = qty * rate;

            com.example.florra_a.models.BillItem item = new com.example.florra_a.models.BillItem(name, no, size, qty, rate, amount);
            billItems.add(item);
            billItemAdapter.notifyItemInserted(billItems.size() - 1);
            
            calculateTotals();
            dialog.dismiss();
        });
    }

    private TextWatcher simpleWatcher(ValueCallback callback) {
        return new TextWatcher() {
            public void beforeTextChanged(CharSequence s, int st, int c, int a) {}
            public void onTextChanged(CharSequence s, int st, int b, int c) {}
            public void afterTextChanged(Editable s) {
                try {
                    callback.onChange(s.length() > 0 ? Double.parseDouble(s.toString()) : 0);
                } catch (Exception e) {
                    callback.onChange(0);
                }
            }
        };
    }

    private void calculateTotals() {
        // Sum up all items
        subtotal = 0.0;
        for (com.example.florra_a.models.BillItem item : billItems) {
            subtotal += item.getAmount();
        }

        double gstAmount = (subtotal * gstPercentage) / 100;
        double grandTotal = subtotal + gstAmount - discount + loading;

        tvSubtotal.setText("₹" + (int) subtotal);
        tvGSTAmount.setText("+ ₹" + (int) gstAmount);
        tvDiscountAmount.setText("- ₹" + (int) discount);
        tvLoadingAmount.setText("+ ₹" + (int) loading);
        tvGrandTotal.setText("₹" + (int) grandTotal);
    }

    private ArrayAdapter<String> createContainsAdapter(List<String> source) {
        final List<String> allItems = new ArrayList<>(source);
        return new ArrayAdapter<String>(this, android.R.layout.simple_dropdown_item_1line, new ArrayList<>(allItems)) {
            private final android.widget.Filter containsFilter = new android.widget.Filter() {
                @Override
                protected FilterResults performFiltering(CharSequence constraint) {
                    FilterResults results = new FilterResults();
                    List<String> filtered = new ArrayList<>();
                    if (constraint == null || constraint.toString().trim().isEmpty()) {
                        filtered.addAll(allItems);
                    } else {
                        String q = constraint.toString().trim().toLowerCase();
                        for (String item : allItems) {
                            if (item != null && item.toLowerCase().contains(q)) {
                                filtered.add(item);
                            }
                        }
                    }
                    results.values = filtered;
                    results.count = filtered.size();
                    return results;
                }

                @Override
                @SuppressWarnings("unchecked")
                protected void publishResults(CharSequence constraint, FilterResults results) {
                    clear();
                    if (results != null && results.values != null) {
                        addAll((List<String>) results.values);
                    }
                    notifyDataSetChanged();
                }
            };

            @Override
            public android.widget.Filter getFilter() {
                return containsFilter;
            }
        };
    }

    private void autoPopulateBySelection(String input, boolean isNameInput, EditText etName, EditText etNo, EditText etSize, EditText etRate) {
        if (input == null || input.isEmpty() || isAutoPopulating) return;
        
        isAutoPopulating = true;
        try {
            for (Product p : allProducts) {
                String tileName = p.getTileName() != null ? p.getTileName() : "";
                String tileNo = p.getTileNo() != null ? p.getTileNo() : "N/A";
                String nameMatch = tileName + " (" + tileNo + ")";
                
                boolean matched = false;
                if (isNameInput) {
                    if (nameMatch.equalsIgnoreCase(input) || tileName.equalsIgnoreCase(input)) matched = true;
                } else {
                    if (p.getTileNo() != null && p.getTileNo().equalsIgnoreCase(input)) matched = true;
                }

                if (matched) {
                    etName.setText(tileName);
                    etNo.setText(p.getTileNo() != null ? p.getTileNo() : "");
                    etSize.setText(p.getSize() != null ? p.getSize() : "");
                    etRate.setText(p.getPrice() != null ? p.getPrice() : "");
                    break;
                }
            }
        } finally {
            isAutoPopulating = false;
        }
    }

    // Simple helper for TextWatcher
    private class SimpleTextWatcher implements android.text.TextWatcher {
        private final java.util.function.Consumer<String> consumer;
        public SimpleTextWatcher(java.util.function.Consumer<String> consumer) { this.consumer = consumer; }
        @Override public void beforeTextChanged(CharSequence s, int start, int count, int after) {}
        @Override public void onTextChanged(CharSequence s, int start, int before, int count) {}
        @Override public void afterTextChanged(android.text.Editable s) { consumer.accept(s.toString()); }
    }

    private void showPreview() {
        String customerName = etCustomerName.getText().toString().trim();
        String customerPhone = etCustomerPhone.getText().toString().trim();

        if (customerName.isEmpty()) {
            Toast.makeText(this, "Please enter customer name", Toast.LENGTH_SHORT).show();
            etCustomerName.requestFocus();
            return;
        }

        if (customerPhone.isEmpty()) {
            Toast.makeText(this, "Please enter phone number", Toast.LENGTH_SHORT).show();
            etCustomerPhone.requestFocus();
            return;
        }

        if (billItems == null || billItems.isEmpty()) {
            Toast.makeText(this, "Please add at least one item", Toast.LENGTH_SHORT).show();
            return;
        }
        
        String billNo = tvBillNo.getText().toString();
        String customerAddress = etCustomerAddress.getText().toString();

        Intent intent = new Intent(this, PreviewBillActivity.class);
        intent.putExtra("billNo", billNo);
        intent.putExtra("date", tvDate.getText().toString());
        intent.putExtra("customerName", customerName);
        intent.putExtra("customerPhone", customerPhone);
        intent.putExtra("customerAddress", customerAddress);
        intent.putExtra("subtotal", tvSubtotal.getText().toString());
        intent.putExtra("gstAmount", tvGSTAmount.getText().toString());
        intent.putExtra("discount", tvDiscountAmount.getText().toString());
        intent.putExtra("grandTotal", tvGrandTotal.getText().toString());
        intent.putExtra("items", (java.io.Serializable) billItems);
        intent.putExtra("gstPercentage", gstPercentage);
        intent.putExtra("loading", loading);
        intent.putExtra("isPreview", true);
        
        startActivity(intent);
    }

    private void fetchProducts() {
        ApiService apiService = RetrofitClient.getApiService();
        apiService.getProducts().enqueue(new Callback<List<Product>>() {
            @Override
            public void onResponse(Call<List<Product>> call, Response<List<Product>> response) {
                if (response.isSuccessful() && response.body() != null) {
                    allProducts = response.body();
                    productSuggestions.clear();
                    numberSuggestions.clear();
                    for (Product p : allProducts) {
                        String suggestion = p.getTileName() + " (" + (p.getTileNo() != null ? p.getTileNo() : "N/A") + ")";
                        productSuggestions.add(suggestion);
                        if (p.getTileNo() != null) numberSuggestions.add(p.getTileNo());
                    }
                }
            }

            @Override
            public void onFailure(Call<List<Product>> call, Throwable t) {
                // Fail silently or log
            }
        });
    }

    interface ValueCallback {
        void onChange(double value);
    }
}
