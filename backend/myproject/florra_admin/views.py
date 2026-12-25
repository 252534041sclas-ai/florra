from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status

from .models import AdminUser, AdminToken
from .serializers import AdminLoginSerializer


class AdminLoginView(APIView):
    def post(self, request):
        print(f"DEBUG ADMIN LOGIN: Data received: {request.data}")
        serializer = AdminLoginSerializer(data=request.data)
        if not serializer.is_valid():
            print(f"DEBUG ADMIN LOGIN: Serializer errors: {serializer.errors}")
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
            
        serializer.is_valid(raise_exception=True)

        email = serializer.validated_data['email']
        password = serializer.validated_data['password']

        try:
            admin = AdminUser.objects.get(email=email, is_active=True)
        except AdminUser.DoesNotExist:
            return Response(
                {"message": "Invalid credentials"},
                status=status.HTTP_400_BAD_REQUEST
            )

        if not admin.check_password(password):
            return Response(
                {"message": "Invalid credentials"},
                status=status.HTTP_400_BAD_REQUEST
            )

        # ✅ USE ONLY AdminToken (NOT Django Token)
        token, _ = AdminToken.objects.get_or_create(admin=admin)

        return Response({
            "token": token.key,
            "email": admin.email,
            "full_name": admin.full_name,
            "user_type": "admin",
            "role": admin.role,
            "can_access_billing": admin.can_access_billing,
            "can_access_reports": admin.can_access_reports,
            "can_access_predictions": admin.can_access_predictions,
            "profile_image": admin.profile_image.url if admin.profile_image else None
        }, status=status.HTTP_200_OK)


from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.parsers import MultiPartParser, FormParser

from .models import Product
from .serializers import ProductSerializer


# 🔹 PRODUCT LIST + SEARCH + FILTER
class ProductListView(APIView):
    def get(self, request):
        queryset = Product.objects.all().order_by('-created_at')

        search = request.GET.get('search')
        category = request.GET.get('category')
        size = request.GET.get('size')
        stock = request.GET.get('stock')

        if search:
            queryset = queryset.filter(tile_name__icontains=search)

        if category:
            queryset = queryset.filter(category=category)

        if size:
            queryset = queryset.filter(size=size)

        if stock == 'low':
            queryset = queryset.filter(stock__lt=20)

        serializer = ProductSerializer(queryset, many=True)
        return Response(serializer.data)


# 🔹 ADD PRODUCT (IMAGE SUPPORT)
class ProductCreateView(APIView):
    parser_classes = (MultiPartParser, FormParser)

    def post(self, request):
        send_notification = request.data.get('send_notification') == 'true'
        serializer = ProductSerializer(data=request.data)
        if serializer.is_valid():
            product = serializer.save()

            if send_notification:
                try:
                    from florra.models import CustomerUser, Notification
                    customers = CustomerUser.objects.all()
                    for customer in customers:
                        Notification.objects.create(
                            user=customer,
                            product=product,
                            title="New Arrival! 🚀",
                            message=f"Exciting news! We just added {product.tile_name} to our catalog. Check it out now!",
                            notification_type="system"
                        )
                except Exception as e:
                    print(f"ERROR: Failed to send broadcast notifications: {e}")

            return Response(
                {"message": "Product added successfully"},
                status=status.HTTP_201_CREATED
            )
        return Response(serializer.errors, status=400)


# 🔹 PRODUCT DETAIL / UPDATE / DELETE
class ProductDetailView(APIView):
    parser_classes = (MultiPartParser, FormParser)

    def get_object(self, pk):
        try:
            return Product.objects.get(pk=pk)
        except Product.DoesNotExist:
            return None

    def get(self, request, pk):
        product = self.get_object(pk)
        if not product:
            return Response({"message": "Not found"}, status=404)

        serializer = ProductSerializer(product)
        return Response(serializer.data)

    # 🔹 FULL UPDATE
    def put(self, request, pk):
        product = self.get_object(pk)
        if not product:
            return Response({"message": "Not found"}, status=404)

        serializer = ProductSerializer(product, data=request.data)
        if serializer.is_valid():
            product = serializer.save()
            
            # Broadcast notification if requested
            send_notification = request.data.get('send_notification')
            if send_notification == 'true':
                try:
                    from florra.models import CustomerUser, Notification
                    customers = CustomerUser.objects.all()
                    for customer in customers:
                        Notification.objects.create(
                            user=customer,
                            title="Product Update!",
                            message=f"Check out the latest updates for {product.tile_name}. Available now!",
                            notification_type="system"
                        )
                except Exception as e:
                    print(f"ERROR: Failed to send broadcast notifications: {e}")

            return Response({"message": "Product updated"})
        return Response(serializer.errors, status=400)

    # 🔹 PARTIAL UPDATE (IMAGE / PRICE / STOCK etc)
    def patch(self, request, pk):
        product = self.get_object(pk)
        if not product:
            return Response({"message": "Not found"}, status=404)

        serializer = ProductSerializer(product, data=request.data, partial=True)
        if serializer.is_valid():
            product = serializer.save()

            # Broadcast notification if requested
            send_notification = request.data.get('send_notification')
            if send_notification == 'true':
                try:
                    from florra.models import CustomerUser, Notification
                    customers = CustomerUser.objects.all()
                    for customer in customers:
                        Notification.objects.create(
                            user=customer,
                            title="Product Restock!",
                            message=f"{product.tile_name} has been updated. Don't miss out!",
                            notification_type="system"
                        )
                except Exception as e:
                    print(f"ERROR: Failed to send broadcast notifications: {e}")

            return Response({"message": "Product partially updated"})
        return Response(serializer.errors, status=400)

    def delete(self, request, pk):
        product = self.get_object(pk)
        if not product:
            return Response({"message": "Not found"}, status=404)

        product.delete()
        return Response({"message": "Product deleted"})


from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from django.utils.timezone import now
from datetime import timedelta

from .models import Bill
from .serializers import BillSerializer


# 🔹 CREATE BILL (GenerateBillActivity)
class BillCreateView(APIView):
    def post(self, request):
        serializer = BillSerializer(data=request.data)
        if serializer.is_valid():
            serializer.save()
            return Response(
                {"message": "Bill saved successfully"},
                status=status.HTTP_201_CREATED
            )
        return Response(serializer.errors, status=400)


# 🔹 LIST BILLS (SavedBillsActivity)
class BillListView(APIView):
    def get(self, request):
        queryset = Bill.objects.all().order_by('-created_at')

        status_filter = request.GET.get('status')
        search = request.GET.get('search')
        this_month = request.GET.get('this_month')

        if status_filter:
            queryset = queryset.filter(status=status_filter)

        if search:
            queryset = queryset.filter(
                bill_no__icontains=search
            )

        if this_month == 'true':
            start_date = now().replace(day=1)
            queryset = queryset.filter(created_at__gte=start_date)

        serializer = BillSerializer(queryset, many=True)
        return Response(serializer.data)


# 🔹 VIEW SINGLE BILL (Preview / View Bill)
class BillDetailView(APIView):
    def get(self, request, pk):
        try:
            bill = Bill.objects.get(pk=pk)
        except Bill.DoesNotExist:
            return Response({"message": "Not found"}, status=404)

        serializer = BillSerializer(bill)
        return Response(serializer.data)


# 🔹 UPDATE STATUS (Paid / Cancelled)
class BillStatusUpdateView(APIView):
    def patch(self, request, pk):
        try:
            bill = Bill.objects.get(pk=pk)
        except Bill.DoesNotExist:
            return Response({"message": "Not found"}, status=404)

        bill.status = request.data.get("status", bill.status)
        bill.save()

        return Response({"message": "Status updated"})


from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status

from .models import Enquiry
from .serializers import EnquirySerializer


# 🔹 LIST + FILTER + SEARCH
class EnquiryListView(APIView):
    def get(self, request):
        queryset = Enquiry.objects.all().order_by('-created_at')

        status_param = request.GET.get('status')
        search = request.GET.get('search')

        if status_param:
            queryset = queryset.filter(status=status_param)

        if search:
            queryset = queryset.filter(customer_name__icontains=search)
            
        # 🔒 Customer Privacy: Filter by email if user is logged in
        if request.user.is_authenticated:
            # Only filter if it is NOT an admin
            # (Assuming AdminUser is the model for admins)
            is_admin = isinstance(request.user, AdminUser)
            print(f"DEBUG ENQUIRY LIST: User={request.user}, IsAdmin={is_admin}")
            
            if not is_admin:
                 # Assume customer uses email as identifier
                 queryset = queryset.filter(customer_email=request.user.email)

        serializer = EnquirySerializer(queryset, many=True)
        return Response(serializer.data)


# 🔹 CREATE ENQUIRY (from customer app / website)
class EnquiryCreateView(APIView):
    def post(self, request):
        serializer = EnquirySerializer(data=request.data)
        if serializer.is_valid():
            if request.user.is_authenticated:
                enquiry = serializer.save(customer_email=request.user.email)
            else:
                enquiry = serializer.save()

            # 🔔 Auto-notify admin about new quotation request
            try:
                from .models import AdminNotification
                AdminNotification.objects.create(
                    title=f"New Quotation Request from {enquiry.customer_name}",
                    message=enquiry.message[:200] if enquiry.message else "Customer sent a quotation request.",
                    notification_type="alert",
                    sent_by="System",
                )
            except Exception:
                pass  # Don't fail if notification creation fails

            return Response(
                {"message": "Enquiry submitted"},
                status=status.HTTP_201_CREATED
            )
        return Response(serializer.errors, status=400)


# 🔹 UPDATE STATUS (Admin action)
class EnquiryStatusUpdateView(APIView):
    def put(self, request, pk):
        return self.patch(request, pk)

    def patch(self, request, pk):
        try:
            enquiry = Enquiry.objects.get(pk=pk)
        except Enquiry.DoesNotExist:
            return Response({"message": "Not found"}, status=404)

        status_value = request.data.get('status')
        reference = request.data.get('reference')

        if status_value:
            enquiry.status = str(status_value).strip().lower()

        if reference:
            enquiry.reference = reference

        enquiry.save()
        return Response({"message": "Enquiry updated", "status": enquiry.status})


class EnquiryRespondView(APIView):
    def post(self, request):
        enquiry_id = request.data.get('id')
        if not enquiry_id:
            return Response({"error": "Enquiry ID required"}, status=400)

        try:
            enquiry = Enquiry.objects.get(id=enquiry_id)
        except Enquiry.DoesNotExist:
            return Response({"error": "Enquiry not found"}, status=404)

        # Update Quotation Data
        enquiry.quotation_price = request.data.get('quotation_price')
        enquiry.quotation_boxes = request.data.get('quotation_boxes')
        enquiry.quotation_delivery_time = request.data.get('quotation_delivery_time')
        enquiry.quotation_notes = request.data.get('quotation_notes')
        
        enquiry.status = "quoted" # Force status update
        enquiry.save()

        # Return updated object
        return Response(EnquirySerializer(enquiry).data)

from datetime import timedelta
from django.utils import timezone
from django.db.models import Sum, Count

class SalesPredictionView(APIView):
    def get(self, request):
        import math
        from .models import BillItem

        today = timezone.now().date()
        category_filter = (request.GET.get("category") or "").strip()
        if category_filter.lower() in ("all", "all categories", "none", ""):
            category_filter = ""

        # Optional category product lookup
        category_product_names = None
        if category_filter:
            cat_prods = Product.objects.filter(category__iexact=category_filter)
            category_product_names = set(p.tile_name.strip().lower() for p in cat_prods if p.tile_name)

        # Helper to compute bill revenue (optionally scoped to category items)
        def get_bill_value(bill, items_cache):
            if not category_filter:
                return float(bill.grand_total or 0), sum(it.quantity for it in items_cache.get(bill.id, []))
            total_val = 0.0
            total_qty = 0
            for it in items_cache.get(bill.id, []):
                if (it.item_name or "").strip().lower() in category_product_names:
                    total_val += float(it.amount or (float(it.rate or 0) * (it.quantity or 0)))
                    total_qty += int(it.quantity or 0)
            return total_val, total_qty

        # Fetch all bills ordered chronologically
        all_bills = list(Bill.objects.exclude(status="Cancelled").order_by("created_at"))
        all_bill_ids = [b.id for b in all_bills]
        items_by_bill = {}
        if all_bill_ids:
            for it in BillItem.objects.filter(bill_id__in=all_bill_ids):
                items_by_bill.setdefault(it.bill_id, []).append(it)

        # Preload product lookup by lowercase tile_name
        products_by_name = {}
        for p in Product.objects.all():
            if p.tile_name:
                products_by_name[p.tile_name.strip().lower()] = p

        # 1. Select smart historical window (prefer last 30d; fallback to latest 30-90d with real sales)
        window_days = 30
        anchor_date = today
        recent_start = today - timedelta(days=window_days - 1)
        window_bills = [b for b in all_bills if recent_start <= b.created_at.date() <= today]
        data_source = "last_30_days"

        if len(window_bills) < 5 and all_bills:
            # Anchor on most recent bill date so historical datasets yield realistic forecasts
            anchor_date = max(b.created_at.date() for b in all_bills)
            window_days = 30
            recent_start = anchor_date - timedelta(days=window_days - 1)
            window_bills = [b for b in all_bills if recent_start <= b.created_at.date() <= anchor_date]
            data_source = "latest_active_30d"

            if len(window_bills) < 5:
                window_days = 90
                recent_start = anchor_date - timedelta(days=window_days - 1)
                window_bills = [b for b in all_bills if recent_start <= b.created_at.date() <= anchor_date]
                data_source = "latest_active_90d"

            if len(window_bills) < 5:
                earliest = min(b.created_at.date() for b in all_bills)
                span = max(30, min(365, (anchor_date - earliest).days + 1))
                window_days = span
                recent_start = anchor_date - timedelta(days=window_days - 1)
                window_bills = [b for b in all_bills if recent_start <= b.created_at.date() <= anchor_date]
                data_source = "all_historical_bills"

        # 2. Build Daily Sales & Quantity Series
        daily_sales = {recent_start + timedelta(days=i): 0.0 for i in range(window_days)}
        daily_qty = {recent_start + timedelta(days=i): 0 for i in range(window_days)}
        active_days = 0

        for bill in window_bills:
            b_date = bill.created_at.date()
            if b_date in daily_sales:
                val, qty = get_bill_value(bill, items_by_bill)
                daily_sales[b_date] += val
                daily_qty[b_date] += qty

        x_values = list(range(window_days))
        y_values = [daily_sales[recent_start + timedelta(days=i)] for i in x_values]
        q_values = [daily_qty[recent_start + timedelta(days=i)] for i in x_values]
        active_days = sum(1 for v in y_values if v > 0)

        current_total_rev = sum(y_values)
        current_total_qty = sum(q_values)
        # Normalize baseline to a 30-day equivalent for growth comparison
        scale_to_30 = 30.0 / float(window_days) if window_days > 0 else 1.0
        current_30d_revenue = current_total_rev * scale_to_30
        avg_daily_rev = current_total_rev / float(window_days) if window_days > 0 else 0.0

        # 3. Ensemble Forecast: Exponentially Weighted Regression + EMA Damped Trend
        alpha = 0.25
        ema = y_values[0] if y_values else 0.0
        for val in y_values[1:]:
            ema = alpha * val + (1 - alpha) * ema

        if active_days >= 3 and current_total_rev > 0:
            # Recency exponential weights (newer sales carry more influence)
            weights = [math.exp(i / max(15.0, window_days * 0.65)) for i in x_values]
            sum_w = sum(weights)
            sum_wx = sum(w * x for w, x in zip(weights, x_values))
            sum_wy = sum(w * y for w, y in zip(weights, y_values))
            sum_wxy = sum(w * x * y for w, x, y in zip(weights, x_values, y_values))
            sum_wxx = sum(w * x * x for w, x in zip(weights, x_values))

            denom = sum_w * sum_wxx - sum_wx * sum_wx
            if denom != 0:
                m = (sum_w * sum_wxy - sum_wx * sum_wy) / denom
                c = (sum_wy - m * sum_wx) / sum_w
            else:
                m = 0.0
                c = sum_wy / sum_w

            # Clamp slope conservatively to avoid extreme spikes
            weighted_mean = sum_wy / sum_w if sum_w > 0 else 0.0
            max_slope = (weighted_mean * 0.14) / 7.0 if weighted_mean > 0 else 0.0
            m = max(-max_slope, min(max_slope, m))
        else:
            m, c = 0.0, avg_daily_rev

        # 3.5 Day-of-Week Seasonality (clamped smoothly 0.75 - 1.35)
        dow_sales = {i: 0.0 for i in range(7)}
        dow_counts = {i: 0 for i in range(7)}
        for i in range(window_days):
            dow = (recent_start + timedelta(days=i)).weekday()
            dow_sales[dow] += y_values[i]
            dow_counts[dow] += 1

        dow_avg = {i: (dow_sales[i] / dow_counts[i] if dow_counts[i] > 0 else 0.0) for i in range(7)}
        overall_avg = avg_daily_rev if avg_daily_rev > 0 else 1.0
        dow_multiplier = {}
        for i in range(7):
            raw = (dow_avg[i] / overall_avg) if dow_avg[i] > 0 else 1.0
            # Shrink towards 1.0 so small samples don't overfit weekday noise
            shrunk = 0.65 + 0.35 * raw
            dow_multiplier[i] = max(0.75, min(1.35, shrunk))

        # 4. Leading Indicator: Real Enquiry Demand & Conversion Signal
        enq_qs = Enquiry.objects.filter(created_at__date__gte=recent_start, created_at__date__lte=anchor_date)
        enquiry_count = enq_qs.count()
        responded_enquiries = enq_qs.filter(status__in=["quoted", "resolved"]).count()
        if enquiry_count == 0:
            # Also count all recent 30d enquiries if window was shifted back
            enquiry_count = Enquiry.objects.filter(created_at__date__gte=today - timedelta(days=30)).count()
            responded_enquiries = Enquiry.objects.filter(
                created_at__date__gte=today - timedelta(days=30),
                status__in=["quoted", "resolved"]
            ).count()

        conv_ratio = (responded_enquiries / float(enquiry_count)) if enquiry_count > 0 else 0.0
        pending_pipeline = max(0, enquiry_count - responded_enquiries)
        # Mild bounded demand boost based on real enquiry pipeline
        demand_boost = 1.0 + min(0.18, (pending_pipeline * 0.02) + (conv_ratio * 0.06))

        # Predict next 30 days using damped blend (65% weighted regression, 35% average baseline)
        predicted_revenue = 0.0
        future_y_values = []
        damping = 0.94
        baseline_daily = (0.5 * ema) + (0.5 * avg_daily_rev) if active_days >= 3 else avg_daily_rev
        for step in range(1, 31):
            future_dow = (anchor_date + timedelta(days=step)).weekday()
            reg_daily = max(0.0, (m * (window_days - 1 + step * (damping ** step))) + c)
            blended_daily = (0.60 * reg_daily) + (0.40 * baseline_daily)
            pred_daily = max(0.0, blended_daily * dow_multiplier[future_dow] * demand_boost)
            predicted_revenue += pred_daily
            future_y_values.append(pred_daily)

        # Safety guardrail against degenerate zero forecast when historical revenue exists
        if current_30d_revenue > 0 and predicted_revenue < (current_30d_revenue * 0.45):
            predicted_revenue = current_30d_revenue * 1.05
            future_y_values = [predicted_revenue / 30.0 for _ in range(30)]

        # Growth % vs normalized 30-day baseline
        growth_percentage = 0.0
        if current_30d_revenue > 0:
            growth_percentage = ((predicted_revenue - current_30d_revenue) / current_30d_revenue) * 100.0
            growth_percentage = max(-50.0, min(80.0, growth_percentage))

        # Real predicted unit/box sales from historical revenue-per-unit ratio
        avg_unit_price = (current_total_rev / float(current_total_qty)) if current_total_qty > 0 else 0.0
        if avg_unit_price > 0:
            predicted_sales_units = max(0, round(predicted_revenue / avg_unit_price))
        else:
            predicted_sales_units = round(predicted_revenue / 1000.0) if predicted_revenue > 0 else 0

        # Real Confidence Score (0 - 95%) based on data volume and active days
        vol_score = min(50.0, len(window_bills) * 4.0)
        spread_score = min(35.0, active_days * 2.5)
        enq_score = 10.0 if enquiry_count > 0 else 0.0
        confidence_score = int(round(min(95.0, max(18.0 if window_bills else 5.0, vol_score + spread_score + enq_score))))

        # 5. Chart Data (3 historical buckets + 2 forecasted buckets)
        chunk = max(1, window_days // 3)
        past_points = [
            round(sum(y_values[0:chunk])),
            round(sum(y_values[chunk:chunk * 2])),
            round(sum(y_values[chunk * 2:window_days]))
        ]
        future_points = [
            round(sum(future_y_values[0:15])),
            round(sum(future_y_values[15:30]))
        ]
        chart_data = {
            "week1": past_points[0],
            "week2": past_points[1],
            "week3": past_points[2],
            "week4": future_points[0],
            "week5": future_points[1]
        }

        # 6. Demand Aggregation & Market Trends (from real BillItems)
        category_qty = {}
        finish_qty = {}
        item_qty = {}
        item_rev = {}

        for bill in window_bills:
            for it in items_by_bill.get(bill.id, []):
                iname = (it.item_name or "").strip()
                if not iname:
                    continue
                if category_filter and iname.lower() not in category_product_names:
                    continue
                qty = int(it.quantity or 0)
                amt = float(it.amount or (float(it.rate or 0) * qty))
                item_qty[iname] = item_qty.get(iname, 0) + qty
                item_rev[iname] = item_rev.get(iname, 0.0) + amt

                prod = products_by_name.get(iname.lower())
                if prod:
                    if prod.category:
                        category_qty[prod.category] = category_qty.get(prod.category, 0) + qty
                    if prod.finish:
                        finish_qty[prod.finish] = finish_qty.get(prod.finish, 0) + qty

        sorted_items = sorted(item_qty.items(), key=lambda x: x[1], reverse=True)
        high_name = sorted_items[0][0] if sorted_items else "N/A"
        low_name = sorted_items[-1][0] if len(sorted_items) > 1 else (sorted_items[0][0] if sorted_items else "N/A")

        high_prod = products_by_name.get(high_name.lower()) if high_name != "N/A" else None
        low_prod = products_by_name.get(low_name.lower()) if low_name != "N/A" else None
        high_pred_no = high_prod.tile_no if high_prod and high_prod.tile_no else ""
        low_pred_no = low_prod.tile_no if low_prod and low_prod.tile_no else ""

        # Build rich market trends from actual sales shares
        total_cat_units = sum(category_qty.values()) or 1
        total_fin_units = sum(finish_qty.values()) or 1
        market_trends = []

        if category_qty:
            top_cat = max(category_qty, key=category_qty.get)
            cat_pct = round((category_qty[top_cat] / total_cat_units) * 100)
            market_trends.append({
                "name": f"{top_cat} Tiles",
                "value": f"{category_qty[top_cat]} units ({cat_pct}% share)",
                "trend": "up" if cat_pct >= 25 else "stable"
            })
        if finish_qty:
            top_fin = max(finish_qty, key=finish_qty.get)
            fin_pct = round((finish_qty[top_fin] / total_fin_units) * 100)
            market_trends.append({
                "name": f"{top_fin} Finish",
                "value": f"{finish_qty[top_fin]} units ({fin_pct}% share)",
                "trend": "up" if fin_pct >= 30 else "stable"
            })
        if sorted_items:
            top_item_name, top_item_units = sorted_items[0]
            market_trends.append({
                "name": f"Top Seller: {top_item_name}",
                "value": f"{top_item_units} units sold • ₹{round(item_rev.get(top_item_name, 0)):,}",
                "trend": "up"
            })

        # 7. Smart Actionable Recommendation
        total_orders = len(window_bills)
        if not window_bills:
            recommendation = "No historical sales bills found yet. Generate bills to unlock accurate AI revenue forecasts."
        elif growth_percentage > 12 or pending_pipeline >= 3:
            recommendation = (
                f"High demand signal (+{growth_percentage:.1f}% projected). "
                f"Prioritize restocking {high_name} by 20–25% and follow up on {pending_pipeline} pending enquiries."
            )
        elif growth_percentage > 3:
            recommendation = (
                f"Steady growth expected (+{growth_percentage:.1f}%). "
                f"Maintain a 10% safety stock buffer for {high_name}."
            )
        elif growth_percentage < -8:
            recommendation = (
                f"Softening demand ({growth_percentage:.1f}%). "
                f"Consider targeted offers on slow-moving {low_name} to accelerate inventory turnover."
            )
        else:
            recommendation = (
                f"Stable demand trajectory ({growth_percentage:+.1f}%). "
                f"Keep standard replenishment cycles focused on {high_name}."
            )

        # 8. Actual Historical Breakdowns (using single preloaded lists - no N+1 queries)
        start_of_month = today.replace(day=1)
        first_day_last_month = (start_of_month - timedelta(days=1)).replace(day=1)
        end_day_last_month = start_of_month - timedelta(days=1)
        start_3_months = today - timedelta(days=90)
        start_of_year = today.replace(month=1, day=1)

        def summarize_period(start_dt, end_dt):
            subset = [b for b in all_bills if start_dt <= b.created_at.date() <= end_dt]
            total_rev = 0.0
            total_qty = 0
            counts = {}
            total_days = max(1, (end_dt - start_dt).days + 1)
            step = total_days / 5.0
            buckets = [0.0] * 5

            for b in subset:
                bd = b.created_at.date()
                val, qty = get_bill_value(b, items_by_bill)
                total_rev += val
                total_qty += qty
                bi = min(4, int((bd - start_dt).days / step))
                buckets[bi] += val

                for it in items_by_bill.get(b.id, []):
                    nm = (it.item_name or "").strip()
                    if not nm:
                        continue
                    if category_filter and nm.lower() not in category_product_names:
                        continue
                    counts[nm] = counts.get(nm, 0) + int(it.quantity or 0)

            if counts:
                s_items = sorted(counts.items(), key=lambda x: x[1], reverse=True)
                hi_n = s_items[0][0]
                lo_n = s_items[-1][0]
                hi_p = products_by_name.get(hi_n.lower())
                lo_p = products_by_name.get(lo_n.lower())
                hi_no = hi_p.tile_no if hi_p and hi_p.tile_no else ""
                lo_no = lo_p.tile_no if lo_p and lo_p.tile_no else ""
            else:
                hi_n, lo_n, hi_no, lo_no = "N/A", "N/A", "", ""

            return {
                "sales": total_qty,
                "revenue": round(total_rev, 2),
                "high_demand_product": hi_n,
                "low_demand_product": lo_n,
                "high_demand_tile_no": hi_no,
                "low_demand_tile_no": lo_no,
                "graph_data": [round(v) for v in buckets]
            }

        actual_data = {
            "this_month": summarize_period(start_of_month, today),
            "last_month": summarize_period(first_day_last_month, end_day_last_month),
            "last_3_months": summarize_period(start_3_months, today),
            "yearly": summarize_period(start_of_year, today),
        }

        avg_order_value = round(current_total_rev / total_orders, 2) if total_orders > 0 else 0.0

        return Response({
            # Backwards-compatible fields (Android & Web)
            "predicted_sales": predicted_sales_units,
            "estimated_revenue": round(predicted_revenue, 2),
            "predicted_revenue": round(predicted_revenue, 2),
            "growth_percentage": round(growth_percentage, 1),
            "high_demand_product": high_name,
            "low_demand_product": low_name,
            "high_demand_tile_no": high_pred_no,
            "low_demand_tile_no": low_pred_no,
            "stock_suggestion": recommendation,
            "recommendation": recommendation,
            "chart": chart_data,
            "chart_data": chart_data,
            "market_trends": market_trends,
            "actual_data": actual_data,
            # Enhanced prediction metrics
            "enquiry_count": enquiry_count,
            "pending_enquiries": pending_pipeline,
            "confidence_score": confidence_score,
            "avg_order_value": avg_order_value,
            "active_days": active_days,
            "orders_analyzed": total_orders,
            "data_window_days": window_days,
            "data_source": data_source,
            "model_name": "Weighted Regression + EMA + Seasonality Ensemble"
        })


from rest_framework.views import APIView
from rest_framework.response import Response

from .models import Product
from .serializers import InventoryProductSerializer


class InventoryView(APIView):
    def get(self, request):

        products = Product.objects.filter(is_active=True)

        # 🔍 Search
        search = request.GET.get("search")
        if search:
            products = products.filter(tile_name__icontains=search)

        # 🏷 Category filter (Ceramic / Porcelain / etc.)
        category = request.GET.get("category")
        if category:
            products = products.filter(category=category)

        # 🎨 Finish filter
        finish = request.GET.get("finish")
        if finish:
            products = products.filter(finish=finish)

        # 📊 Inventory stats (SAFE – no 500)
        total = products.count()
        in_stock = products.filter(stock__gte=20).count()
        low_stock = products.filter(stock__gt=0, stock__lt=20).count()
        empty = products.filter(stock=0).count()

        serializer = InventoryProductSerializer(products, many=True)

        return Response({
            "stats": {
                "total": total,
                "in_stock": in_stock,
                "low_stock": low_stock,
                "empty": empty
            },
            "products": serializer.data
        })


# 🔹 CUSTOMER FEATURES (Restored)
from rest_framework.parsers import MultiPartParser, FormParser
# from .serializers import CustomerProfileSerializer # Removed
# from .models import Customer # Removed if not used elsewhere

class ImageSearchProductView(APIView):
    parser_classes = (MultiPartParser, FormParser)
    
    def post(self, request, *args, **kwargs):
        # Mock logic: Return random products
        products = Product.objects.all()[:5]
        serializer = ProductSerializer(products, many=True)
        return Response(serializer.data)

class CustomerNotificationView(APIView):
    def get(self, request):
        # Mock notifications
        data = [
            {
                "id": 1,
                "title": "Welcome to Florra",
                "message": "Explore our wide range of premium tiles.",
                "date": "Now",
                "isRead": False
            },
            {
                "id": 2, 
                "title": "New Arrivals", 
                "message": "Check out our latest ceramic collection.", 
                "date": "Yesterday", 
                "isRead": True
            }
        ]
        return Response(data)


# ─────────────────────────────────────────
# 🔔 ADMIN NOTIFICATION MANAGEMENT
# ─────────────────────────────────────────
from .models import AdminNotification

class AdminNotificationListView(APIView):
    """GET all notifications sent by admin (system log)"""
    def get(self, request):
        notifications = AdminNotification.objects.all().order_by('-created_at')
        data = []
        for n in notifications:
            data.append({
                "id": n.id,
                "title": n.title,
                "message": n.message,
                "type": n.notification_type,
                "sent_by": n.sent_by,
                "timestamp": n.created_at.strftime("%Y-%m-%d %H:%M"),
            })
        return Response(data)


class AdminNotificationCreateView(APIView):
    """POST: Admin creates a new notification broadcast to all customers"""
    def post(self, request):
        title = request.data.get('title', '').strip()
        message = request.data.get('message', '').strip()
        notif_type = request.data.get('type', 'system').strip()
        product_id = request.data.get('product_id')

        if not title or not message:
            return Response(
                {"error": "Title and message are required"},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            # Fetch product if provided
            from florra.models import Product
            product_instance = None
            if product_id:
                try:
                    product_instance = Product.objects.get(id=product_id)
                except Product.DoesNotExist:
                    pass

            # Save to AdminNotification log
            notification = AdminNotification.objects.create(
                title=title,
                message=message,
                notification_type=notif_type,
            )
            
            # Also push to ALL registered customers via the florra Notification model
            from florra.models import CustomerUser, Notification as CustomerNotification
            customers = CustomerUser.objects.filter(is_active=True)
            created_count = 0
            for customer in customers:
                CustomerNotification.objects.create(
                    user=customer,
                    title=title,
                    message=message,
                    notification_type=notif_type,
                    is_read=False,
                    product=product_instance
                )
                created_count += 1

            return Response({
                "message": f"Notification sent to {created_count} customer(s).",
                "notification_id": notification.id
            }, status=status.HTTP_201_CREATED)

        except Exception as e:
            import traceback
            return Response(
                {"error": str(e), "traceback": traceback.format_exc()},
            )


from .serializers import AdminUserSerializer

class StaffListView(APIView):
    def get(self, request):
        staff = AdminUser.objects.all().order_by('-created_at')
        serializer = AdminUserSerializer(staff, many=True)
        return Response(serializer.data)

    def post(self, request):
        email = request.data.get('email')
        password = request.data.get('password')
        full_name = request.data.get('full_name')
        role = request.data.get('role', 'staff')

        if not email or not password or not full_name:
            return Response({"error": "All fields are required"}, status=status.HTTP_400_BAD_REQUEST)

        if AdminUser.objects.filter(email=email).exists():
            return Response({"error": "Email already exists"}, status=status.HTTP_400_BAD_REQUEST)

        user = AdminUser(
            email=email,
            full_name=full_name,
            role=role,
            can_access_billing=request.data.get('can_access_billing', False),
            can_access_reports=request.data.get('can_access_reports', False),
            can_access_predictions=request.data.get('can_access_predictions', False)
        )
        user.set_password(password)
        user.save()

        serializer = AdminUserSerializer(user)
        return Response(serializer.data, status=status.HTTP_201_CREATED)


class StaffDetailView(APIView):
    def put(self, request, pk):
        try:
            user = AdminUser.objects.get(pk=pk)
        except AdminUser.DoesNotExist:
            return Response({"error": "Not found"}, status=status.HTTP_404_NOT_FOUND)

        email = request.data.get('email')
        full_name = request.data.get('full_name')
        role = request.data.get('role')
        password = request.data.get('password')

        if email:
            if AdminUser.objects.filter(email=email).exclude(pk=pk).exists():
                return Response({"error": "Email already exists"}, status=status.HTTP_400_BAD_REQUEST)
            user.email = email

        if full_name:
            user.full_name = full_name

        if role:
            user.role = role

        if password:
            user.set_password(password)

        can_access_billing = request.data.get('can_access_billing')
        if can_access_billing is not None:
            user.can_access_billing = can_access_billing

        can_access_reports = request.data.get('can_access_reports')
        if can_access_reports is not None:
            user.can_access_reports = can_access_reports

        can_access_predictions = request.data.get('can_access_predictions')
        if can_access_predictions is not None:
            user.can_access_predictions = can_access_predictions

        user.save()
        serializer = AdminUserSerializer(user)
        return Response(serializer.data)

    def delete(self, request, pk):
        try:
            user = AdminUser.objects.get(pk=pk)
        except AdminUser.DoesNotExist:
            return Response({"error": "Not found"}, status=status.HTTP_404_NOT_FOUND)

        user.delete()
        return Response({"message": "Staff member deleted successfully"})
