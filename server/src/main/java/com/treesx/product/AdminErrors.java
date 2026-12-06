package com.treesx.product;
import java.util.stream.Collectors;
import org.springframework.dao.*;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.http.*;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.*;
import org.springframework.http.converter.HttpMessageNotReadableException;

@RestControllerAdvice
public class AdminErrors {
    @ExceptionHandler({ObjectOptimisticLockingFailureException.class})
    public ProblemDetail conflict(Exception e) { return ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT,"内容已被其他窗口修改，请重新读取后再保存"); }
    @ExceptionHandler(DataIntegrityViolationException.class)
    public ProblemDetail integrity(Exception e) { return ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT,"名称或标识重复，或内容仍被引用"); }
    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ProblemDetail invalid(MethodArgumentNotValidException e) {
        String fields=e.getBindingResult().getFieldErrors().stream()
            .map(fe -> fe.getField()+": "+fe.getDefaultMessage())
            .sorted()
            .limit(3)
            .collect(Collectors.joining("；"));
        String detail=fields.isEmpty() ? "请检查必填项、数值范围和展示配置" : fields;
        return ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST,"输入格式不正确："+detail);
    }
    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ProblemDetail unreadable(HttpMessageNotReadableException e) {
        return ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST,"请求内容无法解析，请检查 JSON 格式与字段类型");
    }
}
