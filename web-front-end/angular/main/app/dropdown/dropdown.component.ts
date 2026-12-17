import { Component, EventEmitter, Input, OnInit, Output, ChangeDetectionStrategy } from "@angular/core";

let id = 0;

@Component({
    selector: 'app-ngx-dropdown',
    templateUrl: './dropdown.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class DropdownComponent<T> implements OnInit {
    @Input() items: T[] | null;
    @Input() itemKey: string = 'label';
    @Input() selectedItem?: T;
    @Input() selectionComparator: (src: T | undefined, target: T) => boolean;
    @Output() selectedItemChange = new EventEmitter<T>();
    @Input() placeholder: string = "Please select an item";
    drpId: string;
    drpBtnId: string;

    ngOnInit() {
        this.selectionComparator = this.selectionComparator || this.defaultComparator;
        const uid = id++;
        this.drpId = 'drp' + uid;
        this.drpBtnId = 'drpbtn' + uid;
    }

    defaultComparator = (src: T | undefined, target: T) => src === target;

    label(item: T | undefined): unknown {
        return (item as Record<string, unknown> | undefined)?.[this.itemKey];
    }

    onItemClick(item: T) {
        if (!this.selectionComparator(this.selectedItem, item)) {
            this.selectedItemChange.emit(item);
        }
    }
}